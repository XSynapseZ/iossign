import crypto from 'crypto';
import forge from 'node-forge';
import * as plist from 'plist';
import type { StoredCertificate } from './certUtils.ts';

const MH_MAGIC_64 = 0xfeedfacf;
const FAT_MAGIC = 0xcafebabe;
const FAT_CIGAM = 0xbebafeca;
const LC_SEGMENT_64 = 0x19;
const LC_CODE_SIGNATURE = 0x1d;

const CSMAGIC_REQUIREMENTS = 0xfade0c01;
const CSMAGIC_CODEDIRECTORY = 0xfade0c02;
const CSMAGIC_EMBEDDED_SIGNATURE = 0xfade0cc0;
const CSMAGIC_EMBEDDED_ENTITLEMENTS = 0xfade7171;
const CSMAGIC_BLOBWRAPPER = 0xfade0b01;

const CSSLOT_CODEDIRECTORY = 0;
const CSSLOT_INFOSLOT = 1;
const CSSLOT_REQUIREMENTS = 2;
const CSSLOT_RESOURCEDIR = 3;
const CSSLOT_ENTITLEMENTS = 5;
const CSSLOT_SIGNATURESLOT = 0x10000;

function alignUp(value: number, alignment: number): number {
  return Math.ceil(value / alignment) * alignment;
}

function makeCSBlob(magic: number, payload: Buffer): Buffer {
  const buf = Buffer.alloc(8 + payload.length);
  buf.writeUInt32BE(magic >>> 0, 0);
  buf.writeUInt32BE((8 + payload.length) >>> 0, 4);
  payload.copy(buf, 8);
  return buf;
}

export function extractEntitlementsXmlFromProvision(mobileProvisionBuffer: Buffer): string | null {
  try {
    const provText = mobileProvisionBuffer.toString('utf8');
    const xmlStart = provText.indexOf('<?xml');
    const xmlEnd = provText.indexOf('</plist>');
    if (xmlStart === -1 || xmlEnd === -1) return null;
    const xmlString = provText.slice(xmlStart, xmlEnd + '</plist>'.length);
    const parsed = plist.parse(xmlString) as Record<string, unknown>;
    if (parsed.Entitlements && typeof parsed.Entitlements === 'object') {
      return plist.build(parsed.Entitlements as plist.PlistValue);
    }
    return null;
  } catch {
    return null;
  }
}

function buildCmsSignature(codeDirectoryBlob: Buffer, cert: StoredCertificate): Buffer {
  const p7 = forge.pkcs7.createSignedData();
  p7.content = forge.util.createBuffer(codeDirectoryBlob.toString('binary'), 'raw');
  const certObj = forge.pki.certificateFromPem(cert.certPem);
  const keyObj = forge.pki.privateKeyFromPem(cert.privateKeyPem);
  p7.addCertificate(certObj);

  p7.addSigner({
    key: keyObj,
    certificate: certObj,
    digestAlgorithm: forge.pki.oids.sha256,
    authenticatedAttributes: [
      { type: forge.pki.oids.contentType, value: forge.pki.oids.data },
      { type: forge.pki.oids.messageDigest },
      { type: forge.pki.oids.signingTime, value: new Date().toISOString() },
    ],
  });
  p7.sign({ detached: true });
  const cmsDer = Buffer.from(forge.asn1.toDer(p7.toAsn1()).getBytes(), 'binary');
  return makeCSBlob(CSMAGIC_BLOBWRAPPER, cmsDer);
}

function buildCodeDirectory(params: {
  sliceWithoutSig: Buffer;
  bundleId: string;
  teamId: string;
  infoPlistBuffer: Buffer | null;
  requirementsBlob: Buffer;
  codeResourcesBuffer: Buffer | null;
  entitlementsBlob: Buffer | null;
  execSegBase: number;
  execSegLimit: number;
  isExecutable: boolean;
}): Buffer {
  const pageSizeLog2 = 12; // 4096 bytes
  const pageSize = 1 << pageSizeLog2;
  const codeLimit = params.sliceWithoutSig.length;
  const nCodeSlots = Math.ceil(codeLimit / pageSize);

  const specialHashes: Array<{ slot: number; hash: Buffer }> = [];
  if (params.infoPlistBuffer) {
    specialHashes.push({
      slot: CSSLOT_INFOSLOT,
      hash: crypto.createHash('sha256').update(params.infoPlistBuffer).digest(),
    });
  }
  specialHashes.push({
    slot: CSSLOT_REQUIREMENTS,
    hash: crypto.createHash('sha256').update(params.requirementsBlob).digest(),
  });
  if (params.codeResourcesBuffer) {
    specialHashes.push({
      slot: CSSLOT_RESOURCEDIR,
      hash: crypto.createHash('sha256').update(params.codeResourcesBuffer).digest(),
    });
  }
  if (params.entitlementsBlob) {
    specialHashes.push({
      slot: CSSLOT_ENTITLEMENTS,
      hash: crypto.createHash('sha256').update(params.entitlementsBlob).digest(),
    });
  }

  const nSpecialSlots = specialHashes.reduce((max, item) => Math.max(max, item.slot), 0);
  const hashSize = 32; // SHA-256

  const identBuf = Buffer.from(params.bundleId + '\0', 'utf8');
  const teamBuf = Buffer.from(params.teamId + '\0', 'utf8');

  // CS_CodeDirectory header (version 0x20400 = 88 bytes)
  const headerSize = 88;
  const identOffset = headerSize;
  const teamOffset = identOffset + identBuf.length;
  const hashOffset = teamOffset + teamBuf.length + nSpecialSlots * hashSize;
  const totalSize = hashOffset + nCodeSlots * hashSize;

  const cd = Buffer.alloc(totalSize);
  cd.writeUInt32BE(CSMAGIC_CODEDIRECTORY >>> 0, 0);
  cd.writeUInt32BE(totalSize >>> 0, 4);
  cd.writeUInt32BE(0x00020400, 8); // version
  cd.writeUInt32BE(0, 12); // flags
  cd.writeUInt32BE(hashOffset >>> 0, 16);
  cd.writeUInt32BE(identOffset >>> 0, 20);
  cd.writeUInt32BE(nSpecialSlots >>> 0, 24);
  cd.writeUInt32BE(nCodeSlots >>> 0, 28);
  cd.writeUInt32BE(codeLimit >>> 0, 32);
  cd.writeUInt8(hashSize, 36);
  cd.writeUInt8(2, 37); // kSecCodeSignatureHashAlgorithmSHA256
  cd.writeUInt8(0, 38); // platform
  cd.writeUInt8(pageSizeLog2, 39);
  cd.writeUInt32BE(0, 40); // spare2
  cd.writeUInt32BE(0, 44); // scatterOffset
  cd.writeUInt32BE(teamOffset >>> 0, 48); // teamOffset
  cd.writeUInt32BE(0, 52); // spare3
  cd.writeBigUInt64BE(0n, 56); // codeLimit64
  cd.writeBigUInt64BE(BigInt(params.execSegBase), 64);
  cd.writeBigUInt64BE(BigInt(params.execSegLimit), 72);
  cd.writeBigUInt64BE(params.isExecutable ? 1n : 0n, 80); // CS_EXECSEG_MAIN_BINARY

  identBuf.copy(cd, identOffset);
  teamBuf.copy(cd, teamOffset);

  // Fill special slots backwards from hashOffset
  for (const item of specialHashes) {
    const pos = hashOffset - item.slot * hashSize;
    item.hash.copy(cd, pos);
  }

  // Fill 4KB page hashes
  for (let i = 0; i < nCodeSlots; i++) {
    const start = i * pageSize;
    const end = Math.min(codeLimit, start + pageSize);
    const pageHash = crypto.createHash('sha256').update(params.sliceWithoutSig.subarray(start, end)).digest();
    pageHash.copy(cd, hashOffset + i * hashSize);
  }

  return cd;
}

function buildSuperBlob(blobs: Array<{ type: number; data: Buffer }>): Buffer {
  const headerSize = 12 + blobs.length * 8;
  const totalSize = headerSize + blobs.reduce((sum, b) => sum + b.data.length, 0);
  const out = Buffer.alloc(totalSize);

  out.writeUInt32BE(CSMAGIC_EMBEDDED_SIGNATURE >>> 0, 0);
  out.writeUInt32BE(totalSize >>> 0, 4);
  out.writeUInt32BE(blobs.length >>> 0, 8);

  let cursor = headerSize;
  for (let i = 0; i < blobs.length; i++) {
    out.writeUInt32BE(blobs[i].type >>> 0, 12 + i * 8);
    out.writeUInt32BE(cursor >>> 0, 12 + i * 8 + 4);
    blobs[i].data.copy(out, cursor);
    cursor += blobs[i].data.length;
  }

  return out;
}

function signMachO64Slice(
  sliceInput: Buffer,
  params: {
    bundleId: string;
    cert: StoredCertificate;
    infoPlistBuffer: Buffer | null;
    codeResourcesBuffer: Buffer | null;
    entitlementsXml: string | null;
  },
): Buffer {
  if (sliceInput.length < 32 || sliceInput.readUInt32LE(0) !== MH_MAGIC_64) {
    return sliceInput;
  }

  const filetype = sliceInput.readUInt32LE(12);
  const isExecutable = filetype === 2; // MH_EXECUTE
  const ncmds = sliceInput.readUInt32LE(16);
  const sizeofcmds = sliceInput.readUInt32LE(20);

  let offset = 32;
  let linkeditCmdOffset = -1;
  let linkeditFileOff = 0;
  let codeSigCmdOffset = -1;
  let existingCodeSigDataOff = 0;
  let execSegBase = 0;
  let execSegLimit = 0;
  let firstSectionOffset = sliceInput.length;

  for (let i = 0; i < ncmds; i++) {
    if (offset + 8 > sliceInput.length) break;
    const cmd = sliceInput.readUInt32LE(offset);
    const cmdsize = sliceInput.readUInt32LE(offset + 4);
    if (cmdsize < 8) break;

    if (cmd === LC_SEGMENT_64 && offset + 72 <= sliceInput.length) {
      const segname = sliceInput.subarray(offset + 8, offset + 24).toString('utf8').replace(/\0.*$/, '');
      const fileoff = Number(sliceInput.readBigUInt64LE(offset + 40));
      const filesize = Number(sliceInput.readBigUInt64LE(offset + 48));
      const nsects = sliceInput.readUInt32LE(offset + 64);

      if (segname === '__TEXT') {
        execSegBase = fileoff;
        execSegLimit = filesize;
      } else if (segname === '__LINKEDIT') {
        linkeditCmdOffset = offset;
        linkeditFileOff = fileoff;
      }

      for (let s = 0; s < nsects; s++) {
        const sectOffset = offset + 72 + s * 80;
        if (sectOffset + 56 <= sliceInput.length) {
          const secFileOff = sliceInput.readUInt32LE(sectOffset + 48);
          if (secFileOff > 0 && secFileOff < firstSectionOffset) {
            firstSectionOffset = secFileOff;
          }
        }
      }
    } else if (cmd === LC_CODE_SIGNATURE && offset + 16 <= sliceInput.length) {
      codeSigCmdOffset = offset;
      existingCodeSigDataOff = sliceInput.readUInt32LE(offset + 8);
    }

    offset += cmdsize;
  }

  if (linkeditCmdOffset === -1) {
    return sliceInput;
  }

  // Strip previous code signature bytes if present
  const baseLength =
    codeSigCmdOffset !== -1 && existingCodeSigDataOff > linkeditFileOff && existingCodeSigDataOff <= sliceInput.length
      ? existingCodeSigDataOff
      : sliceInput.length;
  const signOffset = alignUp(baseLength, 16);

  const workSlice = Buffer.alloc(signOffset);
  sliceInput.subarray(0, Math.min(baseLength, signOffset)).copy(workSlice, 0);

  // Insert LC_CODE_SIGNATURE if missing and header padding allows
  if (codeSigCmdOffset === -1) {
    const endOfCmds = 32 + sizeofcmds;
    if (endOfCmds + 16 > firstSectionOffset) {
      // Insufficient header padding to add load command safely
      return sliceInput;
    }
    codeSigCmdOffset = endOfCmds;
    workSlice.writeUInt32LE(ncmds + 1, 16);
    workSlice.writeUInt32LE(sizeofcmds + 16, 20);
    workSlice.writeUInt32LE(LC_CODE_SIGNATURE, codeSigCmdOffset);
    workSlice.writeUInt32LE(16, codeSigCmdOffset + 4);
  }

  const requirementsBlob = Buffer.alloc(12);
  requirementsBlob.writeUInt32BE(CSMAGIC_REQUIREMENTS >>> 0, 0);
  requirementsBlob.writeUInt32BE(12, 4);
  requirementsBlob.writeUInt32BE(0, 8);

  const entitlementsBlob =
    isExecutable && params.entitlementsXml
      ? makeCSBlob(CSMAGIC_EMBEDDED_ENTITLEMENTS, Buffer.from(params.entitlementsXml, 'utf8'))
      : null;

  const assembleBlobs = (sliceToHash: Buffer): Buffer => {
    const cdBlob = buildCodeDirectory({
      sliceWithoutSig: sliceToHash,
      bundleId: params.bundleId,
      teamId: params.cert.info.teamId,
      infoPlistBuffer: isExecutable ? params.infoPlistBuffer : null,
      requirementsBlob,
      codeResourcesBuffer: isExecutable ? params.codeResourcesBuffer : null,
      entitlementsBlob,
      execSegBase,
      execSegLimit,
      isExecutable,
    });
    const cmsBlob = buildCmsSignature(cdBlob, params.cert);
    const list: Array<{ type: number; data: Buffer }> = [
      { type: CSSLOT_CODEDIRECTORY, data: cdBlob },
      { type: CSSLOT_REQUIREMENTS, data: requirementsBlob },
    ];
    if (entitlementsBlob) {
      list.push({ type: CSSLOT_ENTITLEMENTS, data: entitlementsBlob });
    }
    list.push({ type: CSSLOT_SIGNATURESLOT, data: cmsBlob });
    return buildSuperBlob(list);
  };

  // Pass 1: measure exact SuperBlob size and write updated Mach-O header offsets
  const probeSuperBlob = assembleBlobs(workSlice);
  const sigSize = probeSuperBlob.length;

  workSlice.writeUInt32LE(signOffset >>> 0, codeSigCmdOffset + 8);
  workSlice.writeUInt32LE(sigSize >>> 0, codeSigCmdOffset + 12);

  const newLinkeditFileSize = signOffset + sigSize - linkeditFileOff;
  const newLinkeditVmSize = alignUp(newLinkeditFileSize, 16384);
  workSlice.writeBigUInt64LE(BigInt(newLinkeditVmSize), linkeditCmdOffset + 32);
  workSlice.writeBigUInt64LE(BigInt(newLinkeditFileSize), linkeditCmdOffset + 48);

  // Pass 2: compute final CodeDirectory & CMS signature over updated header bytes
  const finalSuperBlob = assembleBlobs(workSlice);
  if (finalSuperBlob.length !== sigSize) {
    // Adjust if ASN.1 DER length varied by 1 byte
    workSlice.writeUInt32LE(finalSuperBlob.length >>> 0, codeSigCmdOffset + 12);
    const adjFileSize = signOffset + finalSuperBlob.length - linkeditFileOff;
    workSlice.writeBigUInt64LE(BigInt(alignUp(adjFileSize, 16384)), linkeditCmdOffset + 32);
    workSlice.writeBigUInt64LE(BigInt(adjFileSize), linkeditCmdOffset + 48);
    const reSigned = assembleBlobs(workSlice);
    return Buffer.concat([workSlice, reSigned]);
  }

  return Buffer.concat([workSlice, finalSuperBlob]);
}

export function signMachOBinary(
  binaryBuffer: Buffer,
  params: {
    bundleId: string;
    cert: StoredCertificate;
    infoPlistBuffer: Buffer | null;
    codeResourcesBuffer: Buffer | null;
    entitlementsXml: string | null;
  },
): Buffer {
  if (binaryBuffer.length < 32) return binaryBuffer;

  const magicBE = binaryBuffer.readUInt32BE(0);
  const magicLE = binaryBuffer.readUInt32LE(0);

  if (magicLE === MH_MAGIC_64) {
    return signMachO64Slice(binaryBuffer, params);
  }

  // Handle Universal / FAT Mach-O binaries (0xCAFEBABE big-endian)
  if (magicBE === FAT_MAGIC || magicBE === FAT_CIGAM) {
    const nfat = binaryBuffer.readUInt32BE(4);
    if (nfat === 0 || nfat > 16 || 8 + nfat * 20 > binaryBuffer.length) {
      return binaryBuffer;
    }

    const slices: Array<{
      cputype: number;
      cpusubtype: number;
      align: number;
      signedSlice: Buffer;
    }> = [];

    for (let i = 0; i < nfat; i++) {
      const archOff = 8 + i * 20;
      const cputype = binaryBuffer.readUInt32BE(archOff);
      const cpusubtype = binaryBuffer.readUInt32BE(archOff + 4);
      const offset = binaryBuffer.readUInt32BE(archOff + 8);
      const size = binaryBuffer.readUInt32BE(archOff + 12);
      const align = binaryBuffer.readUInt32BE(archOff + 16);

      if (offset + size > binaryBuffer.length) return binaryBuffer;
      const rawSlice = binaryBuffer.subarray(offset, offset + size);
      const signedSlice =
        rawSlice.length >= 32 && rawSlice.readUInt32LE(0) === MH_MAGIC_64
          ? signMachO64Slice(rawSlice, params)
          : rawSlice;

      slices.push({ cputype, cpusubtype, align, signedSlice });
    }

    // Reassemble FAT archive with aligned slice offsets
    let cursor = 8 + nfat * 20;
    const placedSlices = slices.map((s) => {
      const alignment = 1 << Math.min(16, Math.max(2, s.align));
      cursor = alignUp(cursor, alignment);
      const sliceOffset = cursor;
      cursor += s.signedSlice.length;
      return { ...s, sliceOffset };
    });

    const out = Buffer.alloc(cursor);
    out.writeUInt32BE(FAT_MAGIC >>> 0, 0);
    out.writeUInt32BE(nfat >>> 0, 4);
    for (let i = 0; i < placedSlices.length; i++) {
      const archOff = 8 + i * 20;
      const item = placedSlices[i];
      out.writeUInt32BE(item.cputype >>> 0, archOff);
      out.writeUInt32BE(item.cpusubtype >>> 0, archOff + 4);
      out.writeUInt32BE(item.sliceOffset >>> 0, archOff + 8);
      out.writeUInt32BE(item.signedSlice.length >>> 0, archOff + 12);
      out.writeUInt32BE(item.align >>> 0, archOff + 16);
      item.signedSlice.copy(out, item.sliceOffset);
    }
    return out;
  }

  return binaryBuffer;
}
