export type CertMethod = 'apple-signin' | 'p12-import' | 'anisette';

export interface CertSourceInfo {
  id: string;
  method: CertMethod;
  label: string;
  commonName: string;
  teamName: string;
  teamId: string;
  serialNumber: string;
  fingerprintSha256: string;
  issuedAt: string;
  expiresAt: string;
  daysRemaining: number;
  provisionedDevicesCount: number;
  isWildcard: boolean;
  anisetteServer?: string;
  appleIdMasked?: string;
  privacyMode: string;
  exportPassword?: string;
}

export interface ParsedIpaInfo {
  ipaId: string;
  fileName: string;
  fileSize: number;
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
  iconUrl: string | null;
  uploadedAt: string;
}

export interface SigningOptions {
  customAppName?: string;
  customBundleId?: string;
  customVersion?: string;
  removePlugIns: boolean;
  enableFileSharing: boolean;
  enableDocumentsInPlace: boolean;
}

export interface SignedAppRecord {
  signedId: string;
  ipaId: string;
  appName: string;
  bundleId: string;
  version: string;
  build: string;
  minOS: string;
  fileSize: number;
  iconUrl: string | null;
  certId: string;
  certLabel: string;
  teamId: string;
  signedAt: string;
  expiresAt: string;
  manifestUrl: string;
  itmsUrl: string;
  downloadUrl: string;
  altStoreUrl: string;
  sideStoreUrl: string;
  qrDataUrl: string;
  codeResourcesCount: number;
  strippedPlugIns: number;
}

export interface RepoAppEntry {
  name: string;
  bundleIdentifier: string;
  developerName?: string;
  version?: string;
  versionDescription?: string;
  localizedDescription?: string;
  iconURL?: string;
  downloadURL?: string;
  size?: number;
  tintColor?: string;
}

export interface RepoSourceData {
  name: string;
  identifier?: string;
  subtitle?: string;
  sourceURL: string;
  apps: RepoAppEntry[];
}
