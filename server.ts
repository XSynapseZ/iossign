import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import express, { type NextFunction, type Request, type Response } from 'express';
import multer from 'multer';
import QRCode from 'qrcode';
import {
  createEphemeralAppleCert,
  parseImportedCertFiles,
  type StoredCertificate,
} from './server/certUtils.ts';
import {
  buildOtaManifestPlist,
  buildSampleDemoIpa,
  inspectIpaBuffer,
  signAndPackageIpa,
  type ParsedIpaDetails,
} from './server/ipaUtils.ts';
import type {
  CertMethod,
  ParsedIpaInfo,
  RepoSourceData,
  SignedAppRecord,
  SigningOptions,
} from './src/types.ts';

const PORT = 3000;
const TEMP_DIR = '/tmp/jimengsign-workspace';
fs.mkdirSync(TEMP_DIR, { recursive: true });

interface StoredIpa {
  info: ParsedIpaInfo;
  details: ParsedIpaDetails;
  filePath: string;
}

interface StoredSignedApp {
  record: SignedAppRecord;
  filePath: string;
  iconBuffer: Buffer | null;
}

interface ChunkUploadSession {
  uploadId: string;
  fileName: string;
  totalSize: number;
  receivedBytes: number;
  filePath: string;
}

const certStore = new Map<string, StoredCertificate>();
const ipaStore = new Map<string, StoredIpa>();
const signedStore = new Map<string, StoredSignedApp>();
const chunkUploads = new Map<string, ChunkUploadSession>();

const upload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, TEMP_DIR),
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname) || '.bin';
      cb(null, `upload_${crypto.randomBytes(8).toString('hex')}${ext}`);
    },
  }),
  limits: { fileSize: 500 * 1024 * 1024 },
});

const memoryUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 20 * 1024 * 1024 },
});

function getPublicBaseUrl(req: Request): string {
  const envUrl = process.env.APP_URL;
  if (envUrl && envUrl.startsWith('http') && !envUrl.includes('MY_APP_URL')) {
    return envUrl.replace(/\/+$/, '');
  }
  const protoHeader = req.get('x-forwarded-proto');
  const proto = protoHeader ? protoHeader.split(',')[0].trim() : req.protocol || 'https';
  const host = req.get('x-forwarded-host') || req.get('host') || `localhost:${PORT}`;
  return `${proto}://${host}`;
}

function isAllowedRemoteUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '0.0.0.0' ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      host.startsWith('169.254.') ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host) ||
      host.endsWith('.local')
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

async function registerInspectedIpa(filePath: string, fileName: string, fileSize: number): Promise<ParsedIpaInfo> {
  const buffer = await fs.promises.readFile(filePath);
  const details = inspectIpaBuffer(buffer);
  const ipaId = `ipa_${crypto.randomBytes(8).toString('hex')}`;
  const iconUrl = details.iconBuffer ? `/api/apps/${ipaId}/icon.png` : null;

  const info: ParsedIpaInfo = {
    ipaId,
    fileName,
    fileSize,
    appName: details.appName,
    bundleId: details.bundleId,
    version: details.version,
    build: details.build,
    minOS: details.minOS,
    executable: details.executable,
    deviceFamilies: details.deviceFamilies,
    pluginsCount: details.pluginsCount,
    pluginNames: details.pluginNames,
    hasExistingSignature: details.hasExistingSignature,
    hasEmbeddedProvision: details.hasEmbeddedProvision,
    iconUrl,
    uploadedAt: new Date().toISOString(),
  };

  ipaStore.set(ipaId, {
    info,
    details,
    filePath,
  });
  return info;
}

async function startServer() {
  const app = express();
  app.set('trust proxy', true);
  app.use(express.json({ limit: '4mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true, service: 'JimengSign' });
  });

  app.post('/api/workspace/restore', (req: Request, res: Response) => {
    const { certId, signedIds } = req.body as { certId?: string | null; signedIds?: string[] };
    const cert = certId ? certStore.get(certId)?.info ?? null : null;
    const signedApps = Array.isArray(signedIds)
      ? signedIds
          .map((id) => signedStore.get(id)?.record)
          .filter((item): item is SignedAppRecord => Boolean(item))
      : [];
    res.json({ certificate: cert, signedApps });
  });

  // 1. Apple Sign-In / Anisette Cert Source
  app.post('/api/certs/apple-signin', async (req: Request, res: Response) => {
    try {
      const { appleId, method, anisetteServer, udid, displayName } = req.body as {
        appleId?: string;
        method?: CertMethod;
        anisetteServer?: string;
        udid?: string;
        displayName?: string;
      };

      const cleanId = (appleId || '').trim();
      if (!cleanId || !cleanId.includes('@')) {
        res.status(400).json({ error: 'Please enter a valid Apple ID email address.' });
        return;
      }

      const certMethod: CertMethod = method === 'anisette' ? 'anisette' : 'apple-signin';
      let verifiedAnisette: string | undefined;

      if (anisetteServer && anisetteServer.trim()) {
        const trimmedAnisette = anisetteServer.trim();
        if (isAllowedRemoteUrl(trimmedAnisette)) {
          try {
            const controller = new AbortController();
            const timer = setTimeout(() => controller.abort(), 2000);
            await fetch(trimmedAnisette, { method: 'GET', signal: controller.signal });
            clearTimeout(timer);
            verifiedAnisette = trimmedAnisette;
          } catch {
            verifiedAnisette = `${trimmedAnisette} (session fallback)`;
          }
        }
      }

      const stored = createEphemeralAppleCert({
        appleId: cleanId,
        method: certMethod,
        displayName,
        anisetteServer: verifiedAnisette,
        udid: udid?.trim() || undefined,
      });

      certStore.set(stored.info.id, stored);
      res.json({ certificate: stored.info });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to initialize Apple certificate session.' });
    }
  });

  // 2. Import Real .p12 + .mobileprovision Certificate Source
  app.post(
    '/api/certs/import',
    memoryUpload.fields([
      { name: 'p12', maxCount: 1 },
      { name: 'mobileprovision', maxCount: 1 },
    ]),
    (req: Request, res: Response) => {
      try {
        const files = req.files as Record<string, Express.Multer.File[]> | undefined;
        const p12File = files?.p12?.[0];
        const provFile = files?.mobileprovision?.[0];
        const password = typeof req.body?.password === 'string' ? req.body.password : '';

        if (!p12File || !provFile) {
          res.status(400).json({ error: 'Both a .p12 certificate and a .mobileprovision profile are required.' });
          return;
        }

        const stored = parseImportedCertFiles({
          p12Buffer: p12File.buffer,
          p12Password: password,
          mobileProvisionBuffer: provFile.buffer,
        });

        certStore.set(stored.info.id, stored);
        res.json({ certificate: stored.info });
      } catch (err) {
        res.status(400).json({
          error:
            err instanceof Error
              ? `Certificate parse error: ${err.message}`
              : 'Could not decrypt .p12 with the provided password.',
        });
      }
    },
  );

  // Export .p12 or .mobileprovision from active cert source
  app.get('/api/certs/:certId/export-p12', (req: Request, res: Response) => {
    const cert = certStore.get(String(req.params.certId));
    if (!cert) {
      res.status(404).json({ error: 'Certificate session not found.' });
      return;
    }
    res.setHeader('Content-Type', 'application/x-pkcs12');
    res.setHeader('Content-Disposition', `attachment; filename="${cert.info.teamId}-dev.p12"`);
    res.setHeader('X-P12-Password', cert.p12Password);
    res.send(cert.p12Buffer);
  });

  app.get('/api/certs/:certId/export-provision', (req: Request, res: Response) => {
    const cert = certStore.get(String(req.params.certId));
    if (!cert) {
      res.status(404).json({ error: 'Certificate session not found.' });
      return;
    }
    res.setHeader('Content-Type', 'application/octet-stream');
    res.setHeader('Content-Disposition', `attachment; filename="${cert.info.teamId}-wildcard.mobileprovision"`);
    res.send(cert.mobileProvisionBuffer);
  });

  app.delete('/api/certs/:certId', (req: Request, res: Response) => {
    const id = String(req.params.certId);
    const existed = certStore.delete(id);
    res.json({ deleted: existed });
  });

  // 3A. Chunked .ipa Upload (bypasses Cloud Run 32 MiB single-request body limit)
  app.post('/api/ipa/upload/init', (req: Request, res: Response) => {
    const { fileName, fileSize } = req.body as { fileName?: string; fileSize?: number };
    const cleanName = (fileName || 'app.ipa').trim();
    if (!cleanName.toLowerCase().endsWith('.ipa')) {
      res.status(400).json({ error: 'Only .ipa iOS application archives are supported.' });
      return;
    }
    const sizeNum = Number(fileSize || 0);
    if (!Number.isFinite(sizeNum) || sizeNum <= 0 || sizeNum > 500 * 1024 * 1024) {
      res.status(400).json({ error: 'Invalid .ipa file size (must be between 1 byte and 500 MB).' });
      return;
    }

    const uploadId = `up_${crypto.randomBytes(10).toString('hex')}`;
    const filePath = path.join(TEMP_DIR, `${uploadId}.ipa`);
    fs.writeFileSync(filePath, Buffer.alloc(0));

    chunkUploads.set(uploadId, {
      uploadId,
      fileName: cleanName,
      totalSize: sizeNum,
      receivedBytes: 0,
      filePath,
    });

    res.json({ uploadId });
  });

  app.post(
    '/api/ipa/upload/chunk',
    express.raw({ type: 'application/octet-stream', limit: '10mb' }),
    async (req: Request, res: Response) => {
      const uploadId = String(req.get('x-upload-id') || '');
      const session = chunkUploads.get(uploadId);
      if (!session) {
        res.status(404).json({ error: 'Upload session expired or not found.' });
        return;
      }

      const chunk = req.body as Buffer;
      if (!Buffer.isBuffer(chunk) || chunk.length === 0) {
        res.status(400).json({ error: 'Empty upload chunk received.' });
        return;
      }

      await fs.promises.appendFile(session.filePath, chunk);
      session.receivedBytes += chunk.length;
      res.json({ receivedBytes: session.receivedBytes });
    },
  );

  app.post('/api/ipa/upload/complete', async (req: Request, res: Response) => {
    const { uploadId } = req.body as { uploadId?: string };
    const session = uploadId ? chunkUploads.get(uploadId) : undefined;
    if (!session) {
      res.status(404).json({ error: 'Upload session not found.' });
      return;
    }
    chunkUploads.delete(session.uploadId);

    try {
      const actualSize = fs.statSync(session.filePath).size;
      const info = await registerInspectedIpa(session.filePath, session.fileName, actualSize);
      res.json({ ipa: info });
    } catch (err) {
      fs.unlink(session.filePath, () => {});
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Unable to parse .ipa archive.',
      });
    }
  });

  // 3B. Direct Single-Request .ipa Upload (kept for compatibility on small files)
  app.post('/api/ipa/inspect', upload.single('ipa'), async (req: Request, res: Response) => {
    const file = req.file;
    if (!file) {
      res.status(400).json({ error: 'No .ipa file was uploaded.' });
      return;
    }

    try {
      const info = await registerInspectedIpa(file.path, file.originalname, file.size);
      res.json({ ipa: info });
    } catch (err) {
      fs.unlink(file.path, () => {});
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Unable to parse .ipa archive.',
      });
    }
  });

  // Generate & inspect a real Sample .ipa
  app.post('/api/ipa/sample', async (_req: Request, res: Response) => {
    try {
      const buffer = buildSampleDemoIpa();
      const filePath = path.join(TEMP_DIR, `sample_${crypto.randomBytes(6).toString('hex')}.ipa`);
      fs.writeFileSync(filePath, buffer);
      const info = await registerInspectedIpa(filePath, 'JimengDemo-2.4.0.ipa', buffer.length);
      res.json({ ipa: info });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to generate sample IPA.' });
    }
  });

  // Pull & inspect an .ipa from an HTTPS URL (e.g. AltStore/SideStore repo app)
  app.post('/api/ipa/from-url', async (req: Request, res: Response) => {
    try {
      const { url, fileName } = req.body as { url?: string; fileName?: string };
      if (!url || !isAllowedRemoteUrl(url)) {
        res.status(400).json({ error: 'Please provide a valid public HTTPS .ipa URL.' });
        return;
      }
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 30000);
      const response = await fetch(url, { signal: controller.signal });
      clearTimeout(timer);

      if (!response.ok) {
        res.status(400).json({ error: `Remote server returned HTTP ${response.status}.` });
        return;
      }

      const arrayBuf = await response.arrayBuffer();
      const buffer = Buffer.from(arrayBuf);
      const filePath = path.join(TEMP_DIR, `remote_${crypto.randomBytes(6).toString('hex')}.ipa`);
      fs.writeFileSync(filePath, buffer);

      const cleanFileName = fileName?.trim() || path.basename(new URL(url).pathname) || 'App.ipa';
      const finalName = cleanFileName.endsWith('.ipa') ? cleanFileName : `${cleanFileName}.ipa`;
      const info = await registerInspectedIpa(filePath, finalName, buffer.length);
      res.json({ ipa: info });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Failed to fetch or inspect remote .ipa.',
      });
    }
  });

  // 4. Sign & Package IPA + Produce OTA Manifest & QR Code
  app.post('/api/apps/:ipaId/sign', async (req: Request, res: Response) => {
    try {
      const ipaId = String(req.params.ipaId);
      const storedIpa = ipaStore.get(ipaId);
      if (!storedIpa) {
        res.status(404).json({ error: 'Uploaded IPA not found. Please upload the .ipa again.' });
        return;
      }

      const { certId, options } = req.body as {
        certId?: string;
        options?: SigningOptions;
      };
      const cert = certId ? certStore.get(certId) : undefined;
      if (!cert) {
        res.status(400).json({ error: 'Please sign in with Apple or import a certificate source first.' });
        return;
      }

      const sourceBuffer = fs.readFileSync(storedIpa.filePath);
      const signingResult = await signAndPackageIpa({
        sourceIpaBuffer: sourceBuffer,
        cert,
        options: options ?? {
          removePlugIns: false,
          enableFileSharing: true,
          enableDocumentsInPlace: true,
        },
      });

      const signedId = `app_${crypto.randomBytes(8).toString('hex')}`;
      const signedFilePath = path.join(TEMP_DIR, `${signedId}.ipa`);
      fs.writeFileSync(signedFilePath, signingResult.signedIpaBuffer);

      const baseUrl = getPublicBaseUrl(req);
      const manifestUrl = `${baseUrl}/api/apps/${signedId}/manifest.plist`;
      const itmsUrl = `itms-services://?action=download-manifest&url=${encodeURIComponent(manifestUrl)}`;
      const downloadUrl = `${baseUrl}/api/apps/${signedId}/download.ipa`;
      const sourceFeedUrl = `${baseUrl}/api/source/${cert.info.id}/apps.json`;
      const altStoreUrl = `altstore://source?url=${encodeURIComponent(sourceFeedUrl)}`;
      const sideStoreUrl = `sidestore://source?url=${encodeURIComponent(sourceFeedUrl)}`;
      const qrDataUrl = await QRCode.toDataURL(itmsUrl, {
        width: 280,
        margin: 2,
        color: { dark: '#0F172A', light: '#FFFFFF' },
      });

      const chosenIconBuffer = storedIpa.details.iconBuffer;

      const record: SignedAppRecord = {
        signedId,
        ipaId,
        appName: signingResult.finalAppName,
        bundleId: signingResult.finalBundleId,
        version: signingResult.finalVersion,
        build: storedIpa.info.build,
        minOS: storedIpa.info.minOS,
        fileSize: signingResult.signedIpaBuffer.length,
        iconUrl: chosenIconBuffer ? `/api/apps/${signedId}/icon.png` : null,
        certId: cert.info.id,
        certLabel: cert.info.label,
        teamId: cert.info.teamId,
        signedAt: new Date().toISOString(),
        expiresAt: cert.info.expiresAt,
        manifestUrl,
        itmsUrl,
        downloadUrl,
        altStoreUrl,
        sideStoreUrl,
        qrDataUrl,
        codeResourcesCount: signingResult.codeResourcesCount,
        strippedPlugIns: signingResult.strippedPlugIns,
      };

      signedStore.set(signedId, {
        record,
        filePath: signedFilePath,
        iconBuffer: chosenIconBuffer,
      });

      res.json({ signedApp: record });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to sign and package the .ipa.',
      });
    }
  });

  // 5. Serve App Icon PNG extracted from the .ipa bundle
  app.get('/api/apps/:id/icon.png', (req: Request, res: Response) => {
    const id = String(req.params.id);
    const signed = signedStore.get(id);
    const ipa = ipaStore.get(id);
    const iconBuffer = signed?.iconBuffer ?? ipa?.details.iconBuffer;
    if (!iconBuffer) {
      res.status(404).send('No icon');
      return;
    }
    res.setHeader('Content-Type', 'image/png');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.send(iconBuffer);
  });

  // Check if manifest.plist is publicly reachable by iOS itunesstored without auth redirects
  app.get('/api/apps/:signedId/reachability', async (req: Request, res: Response) => {
    const signedId = String(req.params.signedId);
    const signed = signedStore.get(signedId);
    if (!signed) {
      res.status(404).json({ reachable: false, status: 404, reason: 'Signed build not found.' });
      return;
    }

    const customBase = typeof req.query.baseUrl === 'string' ? req.query.baseUrl.trim().replace(/\/+$/, '') : '';
    const baseUrl = customBase && isAllowedRemoteUrl(customBase) ? customBase : getPublicBaseUrl(req);
    const manifestUrl = `${baseUrl}/api/apps/${signedId}/manifest.plist`;
    const itmsUrl = `itms-services://?action=download-manifest&url=${encodeURIComponent(manifestUrl)}`;
    const qrDataUrl = await QRCode.toDataURL(itmsUrl, {
      width: 280,
      margin: 2,
      color: { dark: '#0F172A', light: '#FFFFFF' },
    });

    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 3500);
      const probe = await fetch(manifestUrl, { redirect: 'manual', signal: controller.signal });
      clearTimeout(timer);
      const location = probe.headers.get('location') || '';
      const contentType = probe.headers.get('content-type') || '';
      const isXml = contentType.includes('xml') || contentType.includes('plist');
      const reachable = probe.status === 200 && isXml;

      let reason = 'Publicly reachable by iOS iTunes daemon.';
      if (probe.status >= 300 && probe.status < 400 && location.includes('__cookie_check')) {
        reason =
          'AI Studio private preview auth gate (302 __cookie_check) blocks iOS itunesstored. Publish/Share the app publicly or set a public HTTPS host URL.';
      } else if (!reachable) {
        reason = `Endpoint returned HTTP ${probe.status} (${contentType || 'non-XML'}) instead of manifest.plist XML.`;
      }

      res.json({
        reachable,
        status: probe.status,
        reason,
        manifestUrl,
        itmsUrl,
        qrDataUrl,
      });
    } catch (err) {
      res.json({
        reachable: false,
        status: 0,
        reason: err instanceof Error ? err.message : 'Unable to probe manifest URL.',
        manifestUrl,
        itmsUrl,
        qrDataUrl,
      });
    }
  });

  // 6. Serve Apple OTA manifest.plist for itms-services://
  app.get('/api/apps/:signedId/manifest.plist', (req: Request, res: Response) => {
    const signed = signedStore.get(String(req.params.signedId));
    if (!signed) {
      res.status(404).send('Signed build not found');
      return;
    }
    const baseUrl = getPublicBaseUrl(req);
    const xml = buildOtaManifestPlist({
      ipaDownloadUrl: `${baseUrl}/api/apps/${signed.record.signedId}/download.ipa`,
      iconUrl: signed.iconBuffer ? `${baseUrl}/api/apps/${signed.record.signedId}/icon.png` : null,
      bundleId: signed.record.bundleId,
      version: signed.record.version,
      title: signed.record.appName,
    });

    res.setHeader('Content-Type', 'text/xml; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.send(xml);
  });

  // 7. Serve Signed .ipa Download
  app.get('/api/apps/:signedId/download.ipa', (req: Request, res: Response) => {
    const signed = signedStore.get(String(req.params.signedId));
    if (!signed || !fs.existsSync(signed.filePath)) {
      res.status(404).json({ error: 'Signed .ipa not found.' });
      return;
    }
    const safeName = signed.record.appName.replace(/[^a-zA-Z0-9._-]/g, '_') || 'App';
    res.setHeader('Content-Type', 'application/octet-stream');
    res.setHeader('Content-Disposition', `attachment; filename="${safeName}-${signed.record.version}-signed.ipa"`);
    res.sendFile(signed.filePath);
  });

  app.delete('/api/apps/:signedId', (req: Request, res: Response) => {
    const id = String(req.params.signedId);
    const signed = signedStore.get(id);
    if (signed) {
      fs.unlink(signed.filePath, () => {});
      signedStore.delete(id);
    }
    res.json({ deleted: Boolean(signed) });
  });

  // 8. AltStore / SideStore v2 Compatible JSON Source Feed
  app.get('/api/source/:certId/apps.json', (req: Request, res: Response) => {
    const certId = String(req.params.certId);
    const cert = certStore.get(certId);
    const baseUrl = getPublicBaseUrl(req);
    const apps = Array.from(signedStore.values())
      .filter((item) => item.record.certId === certId)
      .map((item) => ({
        name: item.record.appName,
        bundleIdentifier: item.record.bundleId,
        developerName: cert?.info.teamName || 'JimengSign Personal Team',
        subtitle: `Signed via ${item.record.certLabel}`,
        localizedDescription: `Signed on ${new Date(item.record.signedAt).toLocaleDateString()} for iOS ${item.record.minOS}+`,
        iconURL: item.iconBuffer ? `${baseUrl}/api/apps/${item.record.signedId}/icon.png` : undefined,
        tintColor: '#2563EB',
        versions: [
          {
            version: item.record.version,
            date: item.record.signedAt,
            size: item.record.fileSize,
            downloadURL: `${baseUrl}/api/apps/${item.record.signedId}/download.ipa`,
            minOSVersion: item.record.minOS,
          },
        ],
      }));

    res.json({
      name: cert ? `${cert.info.teamName} · JimengSign` : 'JimengSign Source',
      identifier: `io.jimengsign.source.${certId}`,
      subtitle: 'Private IPA signing feed generated by JimengSign',
      sourceURL: `${baseUrl}/api/source/${certId}/apps.json`,
      apps,
    });
  });

  // 9. Fetch & Parse External AltStore/SideStore Repo JSON
  app.post('/api/sources/fetch', async (req: Request, res: Response) => {
    try {
      const { url } = req.body as { url?: string };
      if (!url || !isAllowedRemoteUrl(url)) {
        res.status(400).json({ error: 'Please enter a valid public HTTPS AltStore/SideStore source URL.' });
        return;
      }

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 8000);
      const response = await fetch(url, { signal: controller.signal });
      clearTimeout(timer);

      if (!response.ok) {
        res.status(400).json({ error: `Source URL returned HTTP ${response.status}.` });
        return;
      }

      const raw = (await response.json()) as Record<string, unknown>;
      const rawApps = Array.isArray(raw.apps) ? raw.apps : [];
      const parsedApps = rawApps.slice(0, 40).map((entry: Record<string, unknown>) => {
        const versions = Array.isArray(entry.versions) ? (entry.versions as Array<Record<string, unknown>>) : [];
        const latest = versions[0];
        return {
          name: String(entry.name || 'Unnamed App'),
          bundleIdentifier: String(entry.bundleIdentifier || 'com.example.app'),
          developerName: typeof entry.developerName === 'string' ? entry.developerName : undefined,
          version: typeof entry.version === 'string' ? entry.version : typeof latest?.version === 'string' ? latest.version : undefined,
          versionDescription:
            typeof entry.versionDescription === 'string'
              ? entry.versionDescription
              : typeof latest?.localizedDescription === 'string'
                ? latest.localizedDescription
                : undefined,
          localizedDescription: typeof entry.localizedDescription === 'string' ? entry.localizedDescription : undefined,
          iconURL: typeof entry.iconURL === 'string' ? entry.iconURL : undefined,
          downloadURL: typeof entry.downloadURL === 'string' ? entry.downloadURL : typeof latest?.downloadURL === 'string' ? latest.downloadURL : undefined,
          size: typeof entry.size === 'number' ? entry.size : typeof latest?.size === 'number' ? latest.size : undefined,
          tintColor: typeof entry.tintColor === 'string' ? entry.tintColor : undefined,
        };
      });

      const sourceData: RepoSourceData = {
        name: typeof raw.name === 'string' ? raw.name : 'External AltStore Source',
        identifier: typeof raw.identifier === 'string' ? raw.identifier : undefined,
        subtitle: typeof raw.subtitle === 'string' ? raw.subtitle : undefined,
        sourceURL: url,
        apps: parsedApps,
      };

      res.json({ source: sourceData });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Unable to fetch source JSON.',
      });
    }
  });

  // Unmatched /api/* routes must return JSON 404 instead of falling through to SPA HTML
  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  // Always return JSON for /api/* errors instead of Express HTML error pages
  app.use('/api', (err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    const message = err instanceof Error ? err.message : 'Unexpected server error.';
    res.status(500).json({ error: message });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`JimengSign server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
