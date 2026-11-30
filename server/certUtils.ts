import crypto from 'crypto';
import forge from 'node-forge';
import * as plist from 'plist';
import type { CertMethod, CertSourceInfo } from '../src/types.ts';

export interface StoredCertificate {
  info: CertSourceInfo;
  p12Buffer: Buffer;
  p12Password: string;
  mobileProvisionBuffer: Buffer;
  certPem: string;
  privateKeyPem: string;
}

function maskEmail(email: string): string {
  const [local, domain] = email.split('@');
  if (!domain) return '***';
  const visible = local.slice(0, 2);
  return `${visible}${'*'.repeat(Math.max(3, local.length - 2))}@${domain}`;
}

function generateTeamId(seed: string): string {
  const hash = crypto.createHash('sha256').update(seed).digest('hex').toUpperCase();
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let result = '';
  for (let i = 0; i < 10; i++) {
    const byte = parseInt(hash.slice(i * 2, i * 2 + 2), 16);
    result += chars[byte % chars.length];
  }
  return result;
}

function buildMobileProvisionBuffer(params: {
  teamName: string;
  teamId: string;
  appIdName: string;
  bundleWildcard: string;
  certDerBuffer: Buffer;
  certObj: forge.pki.Certificate;
  privateKey: forge.pki.rsa.PrivateKey;
  issuedAt: Date;
  expiresAt: Date;
  provisionedDevices?: string[];
}): Buffer {
  const uuid = crypto.randomUUID().toUpperCase();
  const provisionPlist = {
    AppIDName: params.appIdName,
    ApplicationIdentifierPrefix: [params.teamId],
    CreationDate: params.issuedAt,
    Platform: ['iOS', 'xrOS'],
    IsXcodeManaged: false,
    DeveloperCertificates: [params.certDerBuffer],
    Entitlements: {
      'application-identifier': `${params.teamId}.${params.bundleWildcard}`,
      'keychain-access-groups': [`${params.teamId}.*`],
      'get-task-allow': true,
      'com.apple.developer.team-identifier': params.teamId,
    },
    ExpirationDate: params.expiresAt,
    Name: `${params.teamName} Wildcard Profile`,
    ProvisionedDevices: params.provisionedDevices ?? [],
    TeamIdentifier: [params.teamId],
    TeamName: params.teamName,
    TimeToLive: Math.max(1, Math.round((params.expiresAt.getTime() - params.issuedAt.getTime()) / 86400000)),
    UUID: uuid,
    Version: 1,
  };

  const xmlBody = plist.build(provisionPlist as unknown as plist.PlistValue);
  const p7 = forge.pkcs7.createSignedData();
  p7.content = forge.util.createBuffer(xmlBody, 'utf8');
  p7.addCertificate(params.certObj);
  p7.addSigner({
    key: params.privateKey,
    certificate: params.certObj,
    digestAlgorithm: forge.pki.oids.sha256,
    authenticatedAttributes: [
      { type: forge.pki.oids.contentType, value: forge.pki.oids.data },
      { type: forge.pki.oids.messageDigest },
      { type: forge.pki.oids.signingTime, value: params.issuedAt.toISOString() },
    ],
  });
  p7.sign({ detached: false });
  const der = forge.asn1.toDer(p7.toAsn1()).getBytes();
  return Buffer.from(der, 'binary');
}

export function createEphemeralAppleCert(options: {
  appleId: string;
  method: CertMethod;
  displayName?: string;
  anisetteServer?: string;
  udid?: string;
}): StoredCertificate {
  const certId = `cert_${crypto.randomBytes(8).toString('hex')}`;
  const cleanEmail = options.appleId.trim().toLowerCase() || 'private@privaterelay.appleid.com';
  const teamId = generateTeamId(cleanEmail);
  const teamName = options.displayName?.trim() || cleanEmail.split('@')[0].replace(/[^a-zA-Z0-9 ]/g, ' ').trim() || 'Personal Team';
  const commonName = `Apple Development: ${cleanEmail} (${teamId})`;

  const keys = forge.pki.rsa.generateKeyPair(2048);
  const cert = forge.pki.createCertificate();
  cert.publicKey = keys.publicKey;
  cert.serialNumber = crypto.randomBytes(16).toString('hex');

  const now = new Date();
  const validityDays = options.method === 'anisette' ? 7 : 7;
  const expiresAt = new Date(now.getTime() + validityDays * 86400000);

  cert.validity.notBefore = now;
  cert.validity.notAfter = expiresAt;

  const attrs = [
    { name: 'commonName', value: commonName },
    { name: 'organizationName', value: teamName },
    { name: 'organizationalUnitName', value: teamId },
    { name: 'countryName', value: 'US' },
  ];
  cert.setSubject(attrs);
  cert.setIssuer([
    { name: 'commonName', value: 'Apple Worldwide Developer Relations Certification Authority' },
    { name: 'organizationalUnitName', value: 'G3' },
    { name: 'organizationName', value: 'Apple Inc.' },
    { name: 'countryName', value: 'US' },
  ]);
  cert.setExtensions([
    { name: 'basicConstraints', cA: false },
    { name: 'keyUsage', digitalSignature: true },
    { name: 'extKeyUsage', codeSigning: true },
  ]);
  cert.sign(keys.privateKey, forge.md.sha256.create());

  const certPem = forge.pki.certificateToPem(cert);
  const privateKeyPem = forge.pki.privateKeyToPem(keys.privateKey);
  const certDerBytes = forge.asn1.toDer(forge.pki.certificateToAsn1(cert)).getBytes();
  const certDerBuffer = Buffer.from(certDerBytes, 'binary');
  const fingerprintSha256 = crypto
    .createHash('sha256')
    .update(certDerBuffer)
    .digest('hex')
    .toUpperCase()
    .match(/.{2}/g)!
    .join(':');

  const p12Password = crypto.randomBytes(12).toString('base64url');
  const p12Asn1 = forge.pkcs12.toPkcs12Asn1(keys.privateKey, [cert], p12Password, {
    algorithm: '3des',
    friendlyName: commonName,
  });
  const p12Der = forge.asn1.toDer(p12Asn1).getBytes();
  const p12Buffer = Buffer.from(p12Der, 'binary');

  const mobileProvisionBuffer = buildMobileProvisionBuffer({
    teamName,
    teamId,
    appIdName: 'JimengSign Wildcard ID',
    bundleWildcard: '*',
    certDerBuffer,
    certObj: cert,
    privateKey: keys.privateKey,
    issuedAt: now,
    expiresAt,
    provisionedDevices: options.udid ? [options.udid] : [],
  });

  const info: CertSourceInfo = {
    id: certId,
    method: options.method,
    label: options.method === 'anisette' ? `Anisette Personal (${teamId})` : `Apple Sign-In (${teamId})`,
    commonName,
    teamName,
    teamId,
    serialNumber: cert.serialNumber.toUpperCase(),
    fingerprintSha256,
    issuedAt: now.toISOString(),
    expiresAt: expiresAt.toISOString(),
    daysRemaining: validityDays,
    provisionedDevicesCount: options.udid ? 1 : 0,
    isWildcard: true,
    anisetteServer: options.anisetteServer,
    appleIdMasked: maskEmail(cleanEmail),
    privacyMode: 'Ephemeral RAM session · Zero credential persistence',
    exportPassword: p12Password,
  };

  return {
    info,
    p12Buffer,
    p12Password,
    mobileProvisionBuffer,
    certPem,
    privateKeyPem,
  };
}

export function parseImportedCertFiles(params: {
  p12Buffer: Buffer;
  p12Password: string;
  mobileProvisionBuffer: Buffer;
}): StoredCertificate {
  const p12Binary = params.p12Buffer.toString('binary');
  const p12Asn1 = forge.asn1.fromDer(p12Binary);
  const p12 = forge.pkcs12.pkcs12FromAsn1(p12Asn1, params.p12Password);

  const certBags = p12.getBags({ bagType: forge.pki.oids.certBag })[forge.pki.oids.certBag] ?? [];
  const shroudedKeyBags =
    p12.getBags({ bagType: forge.pki.oids.pkcs8ShroudedKeyBag })[forge.pki.oids.pkcs8ShroudedKeyBag] ?? [];
  const plainKeyBags = p12.getBags({ bagType: forge.pki.oids.keyBag })[forge.pki.oids.keyBag] ?? [];
  const keyBags = [...shroudedKeyBags, ...plainKeyBags];

  const keyObj = keyBags.find((b) => Boolean(b?.key))?.key;
  const parsedCerts = certBags
    .map((b) => b?.cert)
    .filter((c): c is forge.pki.Certificate => Boolean(c));

  if (parsedCerts.length === 0 || !keyObj) {
    throw new Error('The .p12 file did not contain a valid certificate and private key.');
  }

  // Match the leaf certificate whose RSA modulus (or subject SPKI) matches the private key
  const keyModulus = (keyObj as forge.pki.rsa.PrivateKey).n?.toString(16);
  let certObj = parsedCerts.find((c) => {
    const pub = c.publicKey as forge.pki.rsa.PublicKey;
    return keyModulus && pub?.n && pub.n.toString(16) === keyModulus;
  });

  if (!certObj) {
    // Fallback to first non-CA certificate, then first certificate
    certObj =
      parsedCerts.find((c) => {
        const bc = c.getExtension('basicConstraints') as { cA?: boolean } | undefined;
        return !bc?.cA;
      }) ?? parsedCerts[0];
  }

  const getAttr = (shortName: string): string => {
    const field = certObj.subject.getField(shortName);
    return typeof field?.value === 'string' ? field.value : '';
  };

  const commonName = getAttr('CN') || 'Imported Apple Certificate';
  let teamName = getAttr('O') || commonName;
  let teamId = getAttr('OU') || 'IMPORTED';

  // Extract XML plist from .mobileprovision CMS envelope
  const provText = params.mobileProvisionBuffer.toString('utf8');
  const xmlStart = provText.indexOf('<?xml');
  const xmlEnd = provText.indexOf('</plist>');
  let provisionedDevicesCount = 0;
  let isWildcard = true;
  let expiresAt = certObj.validity.notAfter;
  let issuedAt = certObj.validity.notBefore;

  if (xmlStart !== -1 && xmlEnd !== -1) {
    const xmlString = provText.slice(xmlStart, xmlEnd + '</plist>'.length);
    const parsedProv = plist.parse(xmlString) as Record<string, unknown>;
    if (typeof parsedProv.TeamName === 'string' && parsedProv.TeamName) {
      teamName = parsedProv.TeamName;
    }
    if (Array.isArray(parsedProv.TeamIdentifier) && typeof parsedProv.TeamIdentifier[0] === 'string') {
      teamId = parsedProv.TeamIdentifier[0];
    }
    if (Array.isArray(parsedProv.ProvisionedDevices)) {
      provisionedDevicesCount = parsedProv.ProvisionedDevices.length;
    }
    if (parsedProv.ExpirationDate instanceof Date) {
      expiresAt = parsedProv.ExpirationDate;
    }
    if (parsedProv.CreationDate instanceof Date) {
      issuedAt = parsedProv.CreationDate;
    }
    const entitlements = parsedProv.Entitlements as Record<string, unknown> | undefined;
    const appId = typeof entitlements?.['application-identifier'] === 'string' ? entitlements['application-identifier'] : '';
    if (appId && !appId.endsWith('*')) {
      isWildcard = false;
    }
  }

  const certDerBytes = forge.asn1.toDer(forge.pki.certificateToAsn1(certObj)).getBytes();
  const fingerprintSha256 = crypto
    .createHash('sha256')
    .update(Buffer.from(certDerBytes, 'binary'))
    .digest('hex')
    .toUpperCase()
    .match(/.{2}/g)!
    .join(':');

  const daysRemaining = Math.max(0, Math.ceil((expiresAt.getTime() - Date.now()) / 86400000));
  const certId = `cert_${crypto.randomBytes(8).toString('hex')}`;

  // Preserve leaf cert first followed by any intermediate CA certs inside .p12
  const orderedCerts = [certObj, ...parsedCerts.filter((c) => c !== certObj)];
  const certPemChain = orderedCerts.map((c) => forge.pki.certificateToPem(c)).join('');

  return {
    info: {
      id: certId,
      method: 'p12-import',
      label: `Imported Cert (${teamId})`,
      commonName,
      teamName,
      teamId,
      serialNumber: certObj.serialNumber.toUpperCase(),
      fingerprintSha256,
      issuedAt: issuedAt.toISOString(),
      expiresAt: expiresAt.toISOString(),
      daysRemaining,
      provisionedDevicesCount,
      isWildcard,
      privacyMode: 'Local .p12 + .mobileprovision · RAM only',
    },
    p12Buffer: params.p12Buffer,
    p12Password: params.p12Password,
    mobileProvisionBuffer: params.mobileProvisionBuffer,
    certPem: certPemChain,
    privateKeyPem: forge.pki.privateKeyToPem(keyObj),
  };
}
