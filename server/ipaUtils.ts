import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { execFile } from 'child_process';
import { promisify } from 'util';
import zlib from 'zlib';
import AdmZip from 'adm-zip';
import * as bplist from 'bplist-parser';
import * as plist from 'plist';
import type { StoredCertificate } from './certUtils.ts';
import type { SigningOptions } from '../src/types.ts';
import { extractEntitlementsXmlFromProvision, signMachOBinary } from './machoSigner.ts';

const execFileAsync = promisify(execFile);

export interface ParsedIpaDetails {
  appName: string;
  bundleId: string;
  version: string;
  build: string;
  minOS: string;
  executable: string;
  deviceFamilies: string[];
  pluginsCount: number;
  pluginNames: string[];
  hasExistingSignature: boolean;
  hasEmbeddedProvision: boolean;
  iconBuffer: Buffer | null;
  appFolderPath: string;
  rawInfoPlist: Record<string, unknown>;
}

const PNG_SIG = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

/**
 * Normalizes Apple's proprietary CgBI PNGs (found inside compiled .ipa bundles)
 * into standard RGBA PNGs so browsers and iOS OTA manifest icons render cleanly.
 */
export function normalizePngBuffer(buf: Buffer): Buffer {
  if (buf.length < 24 || !buf.subarray(0, 8).equals(PNG_SIG)) {
    return buf;
  }

  let offset = 8;
  let isCgBI = false;
  let width = 0;
  let height = 0;
  let ihdrData: Buffer | null = null;
  const idatChunks: Buffer[] = [];
  const otherChunks: Array<{ type: string; data: Buffer }> = [];

  while (offset + 12 <= buf.length) {
    const length = buf.readUInt32BE(offset);
    const type = buf.subarray(offset + 4, offset + 8).toString('ascii');
    if (offset + 12 + length > buf.length) break;
    const data = buf.subarray(offset + 8, offset + 8 + length);
    offset += 12 + length;

    if (type === 'CgBI') {
      isCgBI = true;
    } else if (type === 'IHDR') {
      ihdrData = data;
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
    } else if (type === 'IDAT') {
      idatChunks.push(data);
    } else if (type === 'IEND') {
      break;
    } else if (!isCgBI) {
      otherChunks.push({ type, data });
    }
  }

  if (!isCgBI || !ihdrData || idatChunks.length === 0) {
    return buf;
  }

  try {
    const compressed = Buffer.concat(idatChunks);
    const raw = zlib.inflateRawSync(compressed);
    const stride = width * 4 + 1;
    if (raw.length < stride * height) {
      return buf;
    }

    const outRaw = Buffer.alloc(raw.length);
    const bpp = 4;
    for (let y = 0; y < height; y++) {
      const rowStart = y * stride;
      const filterType = raw[rowStart];
      outRaw[rowStart] = 0;

      for (let i = 1; i < stride; i++) {
        const x = raw[rowStart + i];
        const a = i > bpp ? outRaw[rowStart + i - bpp] : 0;
        const b = y > 0 ? outRaw[(y - 1) * stride + i] : 0;
        const c = y > 0 && i > bpp ? outRaw[(y - 1) * stride + i - bpp] : 0;

        let val = x;
        if (filterType === 1) val = (x + a) & 0xff;
        else if (filterType === 2) val = (x + b) & 0xff;
        else if (filterType === 3) val = (x + ((a + b) >> 1)) & 0xff;
        else if (filterType === 4) {
          const p = a + b - c;
          const pa = Math.abs(p - a);
          const pb = Math.abs(p - b);
          const pc = Math.abs(p - c);
          const pr = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
          val = (x + pr) & 0xff;
        }
        outRaw[rowStart + i] = val;
      }

      for (let px = 0; px < width; px++) {
        const p = rowStart + 1 + px * 4;
        const blue = outRaw[p];
        const green = outRaw[p + 1];
        const red = outRaw[p + 2];
        const alpha = outRaw[p + 3];
        if (alpha > 0 && alpha < 255) {
          outRaw[p] = Math.min(255, Math.round((red * 255) / alpha));
          outRaw[p + 1] = Math.min(255, Math.round((green * 255) / alpha));
          outRaw[p + 2] = Math.min(255, Math.round((blue * 255) / alpha));
        } else {
          outRaw[p] = red;
          outRaw[p + 1] = green;
          outRaw[p + 2] = blue;
        }
      }
    }

    const newIdat = zlib.deflateSync(outRaw);

    const makeChunk = (type: string, data: Buffer): Buffer => {
      const lenBuf = Buffer.alloc(4);
      lenBuf.writeUInt32BE(data.length, 0);
      const typeBuf = Buffer.from(type, 'ascii');
      const crcVal = zlib.crc32(Buffer.concat([typeBuf, data])) >>> 0;
      const crcBuf = Buffer.alloc(4);
      crcBuf.writeUInt32BE(crcVal, 0);
      return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
    };

    return Buffer.concat([
      PNG_SIG,
      makeChunk('IHDR', ihdrData),
      ...otherChunks.map((c) => makeChunk(c.type, c.data)),
      makeChunk('IDAT', newIdat),
      makeChunk('IEND', Buffer.alloc(0)),
    ]);
  } catch {
    return buf;
  }
}

export function parsePlistBuffer(buffer: Buffer): Record<string, unknown> {
  if (buffer.subarray(0, 6).toString('ascii') === 'bplist') {
    const parsed = bplist.parseBuffer(buffer);
    return (parsed[0] as Record<string, unknown>) ?? {};
  }
  const xmlText = buffer.toString('utf8');
  return (plist.parse(xmlText) as Record<string, unknown>) ?? {};
}

function collectDeclaredIconNames(info: Record<string, unknown>): string[] {
  const names: string[] = [];
  const pushAll = (val: unknown) => {
    if (typeof val === 'string' && val.trim()) names.push(val.trim());
    else if (Array.isArray(val)) {
      for (const item of val) {
        if (typeof item === 'string' && item.trim()) names.push(item.trim());
      }
    }
  };

  const icons = info.CFBundleIcons as Record<string, unknown> | undefined;
  const primary = icons?.CFBundlePrimaryIcon as Record<string, unknown> | undefined;
  pushAll(primary?.CFBundleIconFiles);
  pushAll(primary?.CFBundleIconName);

  const ipadIcons = info['CFBundleIcons~ipad'] as Record<string, unknown> | undefined;
  const ipadPrimary = ipadIcons?.CFBundlePrimaryIcon as Record<string, unknown> | undefined;
  pushAll(ipadPrimary?.CFBundleIconFiles);
  pushAll(ipadPrimary?.CFBundleIconName);

  pushAll(info.CFBundleIconFiles);
  pushAll(info.CFBundleIconFile);
  return Array.from(new Set(names));
}

function extractBestIpaIcon(
  entries: AdmZip.IZipEntry[],
  appFolderPath: string,
  info: Record<string, unknown>,
): Buffer | null {
  const declaredNames = collectDeclaredIconNames(info).map((n) => n.toLowerCase());
  const bundleFiles = entries.filter((e) => {
    if (e.isDirectory || !e.entryName.startsWith(appFolderPath)) return false;
    const rel = e.entryName.slice(appFolderPath.length);
    return !rel.startsWith('PlugIns/') && !rel.startsWith('Frameworks/') && !rel.startsWith('Watch/');
  });

  const tryPickLargestPng = (candidates: AdmZip.IZipEntry[]): Buffer | null => {
    if (candidates.length === 0) return null;
    candidates.sort((a, b) => b.header.size - a.header.size);
    for (const entry of candidates) {
      const raw = entry.getData();
      if (raw.length >= 24 && raw.subarray(0, 8).equals(PNG_SIG)) {
        return normalizePngBuffer(raw);
      }
    }
    return null;
  };

  // 1. Exact Info.plist declared CFBundleIconFiles / CFBundleIcons matches (root or subfolder path)
  if (declaredNames.length > 0) {
    const matched = bundleFiles.filter((e) => {
      const rel = e.entryName.slice(appFolderPath.length).toLowerCase();
      if (!rel.endsWith('.png')) return false;
      const base = path.posix.basename(rel);
      return declaredNames.some((prefix) => {
        const cleanPrefix = prefix.replace(/^\/+/, '');
        return rel.startsWith(cleanPrefix) || base.startsWith(path.posix.basename(cleanPrefix));
      });
    });
    const picked = tryPickLargestPng(matched);
    if (picked) return picked;
  }

  // 2. Standard iTunesArtwork / iTunesArtwork@2x PNG at root of IPA
  const itunesArtwork = entries.filter((e) => /^iTunesArtwork(@\dx)?(\.png)?$/i.test(e.entryName));
  const pickedArtwork = tryPickLargestPng(itunesArtwork);
  if (pickedArtwork) return pickedArtwork;

  // 3. *AppIcon*.png or *Icon*.png inside Payload/<App>.app/ (including subfolders like app_icons/)
  const appIconMatches = bundleFiles.filter((e) => {
    const rel = e.entryName.slice(appFolderPath.length);
    return /appicon.*\.png$/i.test(path.posix.basename(rel));
  });
  const pickedAppIcon = tryPickLargestPng(appIconMatches);
  if (pickedAppIcon) return pickedAppIcon;

  const genericIconMatches = bundleFiles.filter((e) => {
    const rel = e.entryName.slice(appFolderPath.length);
    return /icon.*\.png$/i.test(path.posix.basename(rel)) && !/tab|selected|unselected/i.test(rel);
  });
  const pickedGeneric = tryPickLargestPng(genericIconMatches);
  if (pickedGeneric) return pickedGeneric;

  // 4. Fallback: any top-level non-launch PNG in the .app folder
  const otherPngs = bundleFiles.filter((e) => {
    const rel = e.entryName.slice(appFolderPath.length);
    return !rel.includes('/') && rel.toLowerCase().endsWith('.png') && !/launch|default|splash/i.test(rel);
  });
  return tryPickLargestPng(otherPngs);
}

export function inspectIpaBuffer(ipaBuffer: Buffer): ParsedIpaDetails {
  const zip = new AdmZip(ipaBuffer);
  const entries = zip.getEntries();

  const infoEntry = entries.find((e) => /^Payload\/[^/]+\.app\/Info\.plist$/i.test(e.entryName));
  if (!infoEntry) {
    throw new Error('Invalid .ipa archive: Payload/<AppName>.app/Info.plist was not found.');
  }

  const appFolderMatch = infoEntry.entryName.match(/^(Payload\/[^/]+\.app\/)/i);
  const appFolderPath = appFolderMatch ? appFolderMatch[1] : 'Payload/App.app/';

  const info = parsePlistBuffer(infoEntry.getData());

  const appName =
    (typeof info.CFBundleDisplayName === 'string' && info.CFBundleDisplayName) ||
    (typeof info.CFBundleName === 'string' && info.CFBundleName) ||
    (typeof info.CFBundleExecutable === 'string' && info.CFBundleExecutable) ||
    'Untitled App';

  const bundleId = typeof info.CFBundleIdentifier === 'string' ? info.CFBundleIdentifier : 'com.unknown.app';
  const version = typeof info.CFBundleShortVersionString === 'string' ? info.CFBundleShortVersionString : '1.0';
  const build = typeof info.CFBundleVersion === 'string' ? info.CFBundleVersion : '1';
  const minOS = typeof info.MinimumOSVersion === 'string' ? info.MinimumOSVersion : '14.0';
  const executable = typeof info.CFBundleExecutable === 'string' ? info.CFBundleExecutable : 'App';

  const familyRaw = Array.isArray(info.UIDeviceFamily) ? info.UIDeviceFamily : [1];
  const deviceFamilies: string[] = [];
  if (familyRaw.includes(1)) deviceFamilies.push('iPhone');
  if (familyRaw.includes(2)) deviceFamilies.push('iPad');
  if (familyRaw.includes(6) || familyRaw.includes(7)) deviceFamilies.push('Apple Vision');
  if (deviceFamilies.length === 0) deviceFamilies.push('iOS');

  const pluginEntries = entries.filter(
    (e) => e.entryName.startsWith(`${appFolderPath}PlugIns/`) && e.entryName.endsWith('.appex/Info.plist'),
  );
  const pluginNames = pluginEntries.map((e) => {
    const parts = e.entryName.split('/');
    return parts.find((p) => p.endsWith('.appex')) || 'Extension.appex';
  });

  const hasExistingSignature = entries.some(
    (e) => e.entryName === `${appFolderPath}_CodeSignature/CodeResources`,
  );
  const hasEmbeddedProvision = entries.some(
    (e) => e.entryName === `${appFolderPath}embedded.mobileprovision`,
  );

  const iconBuffer = extractBestIpaIcon(entries, appFolderPath, info);

  return {
    appName,
    bundleId,
    version,
    build,
    minOS,
    executable,
    deviceFamilies,
    pluginsCount: pluginNames.length,
    pluginNames,
    hasExistingSignature,
    hasEmbeddedProvision,
    iconBuffer,
    appFolderPath,
    rawInfoPlist: info,
  };
}

export async function signAndPackageIpa(params: {
  sourceIpaBuffer: Buffer;
  cert: StoredCertificate;
  options: SigningOptions;
}): Promise<{
  signedIpaBuffer: Buffer;
  finalAppName: string;
  finalBundleId: string;
  finalVersion: string;
  codeResourcesCount: number;
  strippedPlugIns: number;
}> {
  const details = inspectIpaBuffer(params.sourceIpaBuffer);
  const finalAppName = params.options.customAppName?.trim() || details.appName;
  const finalBundleId = params.options.customBundleId?.trim() || details.bundleId;
  const finalVersion = params.options.customVersion?.trim() || details.version;

  const zsignBin = path.resolve(process.cwd(), 'bin/zsign');
  if (fs.existsSync(zsignBin)) {
    const workDir = `/tmp/jimeng-zsign-${crypto.randomBytes(6).toString('hex')}`;
    fs.mkdirSync(workDir, { recursive: true });
    try {
      const keyPath = path.join(workDir, 'key.pem');
      const certPath = path.join(workDir, 'cert.pem');
      const provPath = path.join(workDir, 'embedded.mobileprovision');
      const inPath = path.join(workDir, 'input.ipa');
      const outPath = path.join(workDir, 'output.ipa');

      fs.writeFileSync(keyPath, params.cert.privateKeyPem);
      fs.writeFileSync(certPath, params.cert.certPem);
      fs.writeFileSync(provPath, params.cert.mobileProvisionBuffer);
      fs.writeFileSync(inPath, params.sourceIpaBuffer);

      const args: string[] = [
        '-q',
        '-k', keyPath,
        '-c', certPath,
        '-m', provPath,
        '-b', finalBundleId,
        '-n', finalAppName,
        '-r', finalVersion,
        '-L',
        '-f',
        '-z', '6',
        '-t', workDir,
        '-o', outPath,
      ];
      if (params.options.removePlugIns) args.push('-E');
      if (params.options.enableFileSharing || params.options.enableDocumentsInPlace) args.push('-S');
      args.push(inPath);

      try {
        await execFileAsync(zsignBin, args, { maxBuffer: 16 * 1024 * 1024 });
      } catch (zsignErr) {
        const execErr = zsignErr as { stderr?: string; stdout?: string; message?: string };
        const detailsMsg = (execErr.stderr || execErr.stdout || execErr.message || 'zsign execution failed').trim();
        throw new Error(`zsign signing error: ${detailsMsg.split('\n').slice(-4).join(' ')}`);
      }

      if (!fs.existsSync(outPath)) {
        throw new Error('zsign completed without producing a signed .ipa output.');
      }

      const signedIpaBuffer = fs.readFileSync(outPath);
      const signedZip = new AdmZip(signedIpaBuffer);
      const codeResEntry = signedZip
        .getEntries()
        .find((e) => e.entryName.endsWith('_CodeSignature/CodeResources'));
      let codeResourcesCount = signedZip.getEntries().filter((e) => !e.isDirectory).length;
      if (codeResEntry) {
        try {
          const parsedRes = parsePlistBuffer(codeResEntry.getData());
          const files2 = parsedRes.files2 as Record<string, unknown> | undefined;
          const files1 = parsedRes.files as Record<string, unknown> | undefined;
          codeResourcesCount = Object.keys(files2 || files1 || {}).length || codeResourcesCount;
        } catch {
          // Keep entry count
        }
      }

      return {
        signedIpaBuffer,
        finalAppName,
        finalBundleId,
        finalVersion,
        codeResourcesCount,
        strippedPlugIns: params.options.removePlugIns ? details.pluginsCount : 0,
      };
    } finally {
      fs.rmSync(workDir, { recursive: true, force: true });
    }
  }

  // Fallback JS Mach-O signer if zsign binary is unavailable
  const zip = new AdmZip(params.sourceIpaBuffer);
  const appFolder = details.appFolderPath;

  const updatedPlist = { ...details.rawInfoPlist };

  updatedPlist.CFBundleDisplayName = finalAppName;
  updatedPlist.CFBundleName = finalAppName;
  updatedPlist.CFBundleIdentifier = finalBundleId;
  updatedPlist.CFBundleShortVersionString = finalVersion;

  if (params.options.enableFileSharing) {
    updatedPlist.UIFileSharingEnabled = true;
  }
  if (params.options.enableDocumentsInPlace) {
    updatedPlist.LSSupportsOpeningDocumentsInPlace = true;
  }

  const infoPlistBuffer = Buffer.from(plist.build(updatedPlist as unknown as plist.PlistValue), 'utf8');
  zip.updateFile(`${appFolder}Info.plist`, infoPlistBuffer);

  // Strip PlugIns if requested
  let strippedPlugIns = 0;
  if (params.options.removePlugIns) {
    const pluginPrefix = `${appFolder}PlugIns/`;
    const toRemove = zip.getEntries().filter((e) => e.entryName.startsWith(pluginPrefix));
    strippedPlugIns = details.pluginsCount;
    for (const entry of toRemove) {
      zip.deleteFile(entry.entryName);
    }
  }

  // Embed active provisioning profile
  const provisionPath = `${appFolder}embedded.mobileprovision`;
  if (zip.getEntry(provisionPath)) {
    zip.updateFile(provisionPath, params.cert.mobileProvisionBuffer);
  } else {
    zip.addFile(provisionPath, params.cert.mobileProvisionBuffer);
  }

  const entitlementsXml = extractEntitlementsXmlFromProvision(params.cert.mobileProvisionBuffer);

  // Re-sign embedded .dylib & .framework Mach-O binaries before computing CodeResources
  for (const entry of zip.getEntries()) {
    if (entry.isDirectory || !entry.entryName.startsWith(appFolder)) continue;
    const isDylib = entry.entryName.endsWith('.dylib');
    const fwMatch = entry.entryName.match(/Frameworks\/([^/]+)\.framework\/\1$/);
    if (isDylib || fwMatch) {
      const signedLib = signMachOBinary(entry.getData(), {
        bundleId: fwMatch ? `${finalBundleId}.${fwMatch[1]}` : `${finalBundleId}.dylib`,
        cert: params.cert,
        infoPlistBuffer: null,
        codeResourcesBuffer: null,
        entitlementsXml: null,
      });
      zip.updateFile(entry.entryName, signedLib);
    }
  }

  // Compute real SHA-1 & SHA-256 digests for _CodeSignature/CodeResources
  const filesMap: Record<string, { hash: Buffer; hash2: Buffer }> = {};
  const mainExecPath = `${appFolder}${details.executable}`;
  for (const entry of zip.getEntries()) {
    if (
      !entry.isDirectory &&
      entry.entryName.startsWith(appFolder) &&
      !entry.entryName.startsWith(`${appFolder}_CodeSignature/`) &&
      entry.entryName !== mainExecPath
    ) {
      const relPath = entry.entryName.slice(appFolder.length);
      const data = entry.getData();
      filesMap[relPath] = {
        hash: crypto.createHash('sha1').update(data).digest(),
        hash2: crypto.createHash('sha256').update(data).digest(),
      };
    }
  }

  const codeResourcesPlist = plist.build({
    files: Object.fromEntries(Object.entries(filesMap).map(([k, v]) => [k, v.hash])),
    files2: Object.fromEntries(Object.entries(filesMap).map(([k, v]) => [k, { hash: v.hash, hash2: v.hash2 }])),
    rules: {
      '^.*': true,
      '^.*\\.lproj/': { optional: true, weight: 1000 },
      '^.*\\.lproj/locversion.plist$': { omit: true, weight: 1100 },
      '^Base\\.lproj/': { weight: 1010 },
      '^version.plist$': true,
    },
    rules2: {
      '.*\\.dSYM($|/)': { weight: 11 },
      '^(.*/)?\\.DS_Store$': { omit: true, weight: 2000 },
      '^.*': true,
      '^.*\\.lproj/': { optional: true, weight: 1000 },
      '^.*\\.lproj/locversion.plist$': { omit: true, weight: 1100 },
      '^Base\\.lproj/': { weight: 1010 },
      '^Info\\.plist$': { omit: true, weight: 20 },
      '^PkgInfo$': { omit: true, weight: 20 },
      '^embedded\\.provisionprofile$': { weight: 20 },
      '^version\\.plist$': { weight: 20 },
    },
  } as unknown as plist.PlistValue);

  const codeResourcesBuffer = Buffer.from(codeResourcesPlist, 'utf8');
  const codeResourcesPath = `${appFolder}_CodeSignature/CodeResources`;
  if (zip.getEntry(codeResourcesPath)) {
    zip.updateFile(codeResourcesPath, codeResourcesBuffer);
  } else {
    zip.addFile(codeResourcesPath, codeResourcesBuffer);
  }

  // Re-sign main Mach-O executable with LC_CODE_SIGNATURE (CodeDirectory + Entitlements + CMS signature)
  const mainExecEntry = zip.getEntry(mainExecPath);
  if (mainExecEntry) {
    const signedMain = signMachOBinary(mainExecEntry.getData(), {
      bundleId: finalBundleId,
      cert: params.cert,
      infoPlistBuffer,
      codeResourcesBuffer,
      entitlementsXml,
    });
    zip.updateFile(mainExecPath, signedMain);
  }

  return {
    signedIpaBuffer: zip.toBuffer(),
    finalAppName,
    finalBundleId,
    finalVersion,
    codeResourcesCount: Object.keys(filesMap).length,
    strippedPlugIns,
  };
}

export function buildOtaManifestPlist(params: {
  ipaDownloadUrl: string;
  iconUrl: string | null;
  bundleId: string;
  version: string;
  title: string;
}): string {
  const assets: Array<Record<string, unknown>> = [
    {
      kind: 'software-package',
      url: params.ipaDownloadUrl,
    },
  ];

  if (params.iconUrl) {
    assets.push(
      { kind: 'display-image', 'needs-shine': false, url: params.iconUrl },
      { kind: 'full-size-image', 'needs-shine': false, url: params.iconUrl },
    );
  }

  const manifest = {
    items: [
      {
        assets,
        metadata: {
          'bundle-identifier': params.bundleId,
          'bundle-version': params.version,
          kind: 'software',
          'platform-identifier': 'com.apple.platform.iphoneos',
          title: params.title,
        },
      },
    ],
  };

  return plist.build(manifest as unknown as plist.PlistValue);
}

/**
 * Generates a real 128x128 PNG icon and a valid .ipa archive for users
 * who want to test the full inspection, Mach-O signing, and OTA install pipeline immediately.
 */
export function buildSampleDemoIpa(): Buffer {
  const width = 128;
  const height = 128;
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) {
    const rowStart = y * (width * 4 + 1);
    raw[rowStart] = 0;
    for (let x = 0; x < width; x++) {
      const p = rowStart + 1 + x * 4;
      const t = (x + y) / (width + height);
      const dx = x - width / 2;
      const dy = y - height / 2;
      const dist = Math.sqrt(dx * dx + dy * dy);
      const inDiamond = Math.abs(dx) + Math.abs(dy) < 34 && Math.abs(dx) + Math.abs(dy) > 16;

      if (inDiamond || dist < 10) {
        raw[p] = 255;
        raw[p + 1] = 255;
        raw[p + 2] = 255;
        raw[p + 3] = 255;
      } else {
        raw[p] = Math.round(37 + t * 55);
        raw[p + 1] = Math.round(99 - t * 20);
        raw[p + 2] = Math.round(235 + t * 15);
        raw[p + 3] = 255;
      }
    }
  }

  const makeChunk = (type: string, data: Buffer): Buffer => {
    const lenBuf = Buffer.alloc(4);
    lenBuf.writeUInt32BE(data.length, 0);
    const typeBuf = Buffer.from(type, 'ascii');
    const crcVal = zlib.crc32(Buffer.concat([typeBuf, data])) >>> 0;
    const crcBuf = Buffer.alloc(4);
    crcBuf.writeUInt32BE(crcVal, 0);
    return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const iconPng = Buffer.concat([
    PNG_SIG,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', zlib.deflateSync(raw)),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);

  const infoPlistXml = plist.build({
    CFBundleDevelopmentRegion: 'en',
    CFBundleDisplayName: 'Jimeng Demo',
    CFBundleExecutable: 'JimengDemo',
    CFBundleIconFiles: ['AppIcon60x60'],
    CFBundleIdentifier: 'io.jimengsign.demo',
    CFBundleInfoDictionaryVersion: '6.0',
    CFBundleName: 'JimengDemo',
    CFBundlePackageType: 'APPL',
    CFBundleShortVersionString: '2.4.0',
    CFBundleVersion: '240',
    LSRequiresIPhoneOS: true,
    MinimumOSVersion: '15.0',
    UIDeviceFamily: [1, 2],
  } as unknown as plist.PlistValue);

  // Build a structurally valid minimal 64-bit ARM64 Mach-O binary with __TEXT(__text) + __LINKEDIT
  const macho = Buffer.alloc(4096);
  macho.writeUInt32LE(0xfeedfacf, 0); // MH_MAGIC_64
  macho.writeUInt32LE(0x0100000c, 4); // CPU_TYPE_ARM64
  macho.writeUInt32LE(0, 8);
  macho.writeUInt32LE(2, 12); // MH_EXECUTE
  macho.writeUInt32LE(2, 16); // ncmds = 2
  macho.writeUInt32LE(224, 20); // sizeofcmds = (72 + 80) + 72
  macho.writeUInt32LE(0x00200085, 24);
  // LC_SEGMENT_64 __TEXT at 32 (72 + 80 = 152 bytes)
  macho.writeUInt32LE(0x19, 32);
  macho.writeUInt32LE(152, 36);
  macho.write('__TEXT', 40, 'utf8');
  macho.writeBigUInt64LE(0x100000000n, 56); // vmaddr
  macho.writeBigUInt64LE(4096n, 64); // vmsize
  macho.writeBigUInt64LE(0n, 72); // fileoff
  macho.writeBigUInt64LE(4096n, 80); // filesize
  macho.writeUInt32LE(5, 88); // maxprot
  macho.writeUInt32LE(5, 92); // initprot
  macho.writeUInt32LE(1, 96); // nsects = 1
  // section_64 __text at 104 (80 bytes)
  macho.write('__text', 104, 'utf8');
  macho.write('__TEXT', 120, 'utf8');
  macho.writeBigUInt64LE(0x100000800n, 136); // addr
  macho.writeBigUInt64LE(16n, 144); // size
  macho.writeUInt32LE(2048, 152); // offset (leaves 32..2048 free for LoadCommands)
  macho.writeUInt32LE(2, 156); // align
  // LC_SEGMENT_64 __LINKEDIT at 184 (72 bytes)
  macho.writeUInt32LE(0x19, 184);
  macho.writeUInt32LE(72, 188);
  macho.write('__LINKEDIT', 192, 'utf8');
  macho.writeBigUInt64LE(0x100004000n, 208);
  macho.writeBigUInt64LE(16384n, 216);
  macho.writeBigUInt64LE(4096n, 224);
  macho.writeBigUInt64LE(0n, 232);

  const zip = new AdmZip();
  zip.addFile('Payload/JimengDemo.app/Info.plist', Buffer.from(infoPlistXml, 'utf8'));
  zip.addFile('Payload/JimengDemo.app/AppIcon60x60@2x.png', iconPng);
  zip.addFile('Payload/JimengDemo.app/PkgInfo', Buffer.from('APPL????', 'utf8'));
  zip.addFile('Payload/JimengDemo.app/JimengDemo', macho);
  zip.addFile(
    'Payload/JimengDemo.app/PlugIns/JimengWidget.appex/Info.plist',
    Buffer.from(
      plist.build({
        CFBundleIdentifier: 'io.jimengsign.demo.widget',
        CFBundleDisplayName: 'Jimeng Widget',
        CFBundleVersion: '1',
      } as unknown as plist.PlistValue),
      'utf8',
    ),
  );

  return zip.toBuffer();
}
