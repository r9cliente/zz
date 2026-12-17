import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export interface CodeSignCredentials {
  certPem: string;
  keyPem: string;
  chainPem?: string;
}

export interface PeAuthenticodeInfo {
  signed: boolean;
  authenticodeSha256: string;
  certTableOffset: number;
  certTableSize: number;
  publisherSubject?: string;
}

const WIN_CERT_REVISION_2_0 = 0x0200;
const WIN_CERT_TYPE_PKCS_SIGNED_DATA = 0x0002;

function derLength(len: number): Buffer {
  if (len < 0x80) return Buffer.from([len]);
  const bytes: number[] = [];
  let n = len;
  while (n > 0) {
    bytes.unshift(n & 0xff);
    n >>>= 8;
  }
  return Buffer.from([0x80 | bytes.length, ...bytes]);
}

function derWrap(tag: number, content: Buffer): Buffer {
  return Buffer.concat([Buffer.from([tag]), derLength(content.length), content]);
}

function derSequence(items: Buffer[]): Buffer {
  return derWrap(0x30, Buffer.concat(items));
}

function encodeOid(oidStr: string): Buffer {
  const parts = oidStr.split('.').map((n) => Number.parseInt(n, 10));
  const out: number[] = [parts[0] * 40 + parts[1]];
  for (let i = 2; i < parts.length; i += 1) {
    let v = parts[i];
    const encoded: number[] = [v & 0x7f];
    v >>>= 7;
    while (v > 0) {
      encoded.unshift((v & 0x7f) | 0x80);
      v >>>= 7;
    }
    out.push(...encoded);
  }
  return derWrap(0x06, Buffer.from(out));
}

/**
 * Computes the Microsoft Authenticode SHA-256 hash of a PE32+ binary:
 * excludes the 4-byte CheckSum (0xD8), the 8-byte DataDirectory[4] CertificateTable entry (0x128),
 * and any trailing WIN_CERTIFICATE bytes past existing security directory offset.
 */
export function computePeAuthenticodeSha256(peBuffer: Buffer): Buffer {
  const peOffset = peBuffer.readUInt32LE(0x3c);
  const optHeaderOffset = peOffset + 24;
  const checksumOffset = optHeaderOffset + 0x40; // 0xD8 for our PE32+ layout
  const dataDirsOffset = optHeaderOffset + 0x70; // 0x108 for PE32+
  const certEntryOffset = dataDirsOffset + 4 * 8; // 0x128 (DataDirectory[4])

  const existingCertOff = peBuffer.readUInt32LE(certEntryOffset);
  const existingCertLen = peBuffer.readUInt32LE(certEntryOffset + 4);
  const hashEnd =
    existingCertOff > 0 && existingCertLen > 0 && existingCertOff <= peBuffer.length
      ? existingCertOff
      : peBuffer.length;

  return crypto
    .createHash('sha256')
    .update(peBuffer.subarray(0, checksumOffset))
    .update(peBuffer.subarray(checksumOffset + 4, certEntryOffset))
    .update(peBuffer.subarray(certEntryOffset + 8, hashEnd))
    .digest();
}

/**
 * Builds ASN.1 DER `SpcIndirectDataContent` (OID 1.3.6.1.4.1.311.2.1.4) wrapping
 * `SPC_PE_IMAGE_DATA_OBJID` (1.3.6.1.4.1.311.2.1.15) and SHA-256 DigestInfo.
 */
export function buildSpcIndirectDataContentDer(sha256Digest: Buffer): Buffer {
  // SpcPeImageData ::= SEQUENCE { flags BIT STRING {0}, file [0] EXPLICIT [2] IMPLICIT BMPSTRING "" }
  const spcLink = derWrap(0xa0, derWrap(0x82, Buffer.alloc(0)));
  const spcPeImageData = derSequence([derWrap(0x03, Buffer.from([0x00])), spcLink]);
  const spcAttr = derSequence([encodeOid('1.3.6.1.4.1.311.2.1.15'), spcPeImageData]);

  // DigestInfo ::= SEQUENCE { AlgorithmIdentifier (sha256 + NULL), OCTET STRING }
  const algId = derSequence([encodeOid('2.16.840.1.101.3.4.2.1'), derWrap(0x05, Buffer.alloc(0))]);
  const digestInfo = derSequence([algId, derWrap(0x04, sha256Digest)]);

  return derSequence([spcAttr, digestInfo]);
}

function readCertSubject(certPem: string): string {
  try {
    const x509 = new crypto.X509Certificate(certPem);
    return x509.subject.replace(/\r?\n/g, ', ');
  } catch {
    return 'ZapSaaSPro Publisher Certificate';
  }
}

export function resolveConfiguredCodeSignCredentials(): CodeSignCredentials | null {
  let certPem = (process.env.CODESIGN_CERT_PEM || '').replace(/\\n/g, '\n').trim();
  let keyPem = (process.env.CODESIGN_KEY_PEM || '').replace(/\\n/g, '\n').trim();
  const chainPem = (process.env.CODESIGN_CHAIN_PEM || '').replace(/\\n/g, '\n').trim();

  if ((!certPem || !keyPem) && process.env.CODESIGN_CERT_FILE && process.env.CODESIGN_KEY_FILE) {
    try {
      if (fs.existsSync(process.env.CODESIGN_CERT_FILE) && fs.existsSync(process.env.CODESIGN_KEY_FILE)) {
        certPem = fs.readFileSync(process.env.CODESIGN_CERT_FILE, 'utf-8').trim();
        keyPem = fs.readFileSync(process.env.CODESIGN_KEY_FILE, 'utf-8').trim();
      }
    } catch {
      return null;
    }
  }

  if (!certPem || !keyPem) return null;
  return { certPem, keyPem, ...(chainPem ? { chainPem } : {}) };
}

/**
 * Signs a PE32+ Windows `.exe` buffer with a genuine PKCS#7 / CMS Authenticode signature
 * inside `WIN_CERTIFICATE` (`IMAGE_DIRECTORY_ENTRY_SECURITY` / `DataDirectory[4]`) and updates PE CheckSum.
 */
export function signPeBinaryWithAuthenticode(
  peBuffer: Buffer,
  credentials: CodeSignCredentials,
  recomputeChecksumFn: (buf: Buffer, checksumOffset: number) => number,
): { signedBuffer: Buffer; info: PeAuthenticodeInfo } {
  const peOffset = peBuffer.readUInt32LE(0x3c);
  const optHeaderOffset = peOffset + 24;
  const checksumOffset = optHeaderOffset + 0x40;
  const certEntryOffset = optHeaderOffset + 0x70 + 4 * 8;

  const authenticodeDigest = computePeAuthenticodeSha256(peBuffer);
  const spcContentDer = buildSpcIndirectDataContentDer(authenticodeDigest);

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'zsp-authsign-'));
  let pkcs7Der: Buffer;
  try {
    const contentFile = path.join(tmpDir, 'spc.der');
    const certFile = path.join(tmpDir, 'cert.pem');
    const keyFile = path.join(tmpDir, 'key.pem');
    const outFile = path.join(tmpDir, 'sig.der');
    fs.writeFileSync(contentFile, spcContentDer);
    fs.writeFileSync(certFile, credentials.certPem, 'utf-8');
    fs.writeFileSync(keyFile, credentials.keyPem, 'utf-8');

    const args = [
      'cms',
      '-sign',
      '-in',
      contentFile,
      '-inform',
      'DER',
      '-signer',
      certFile,
      '-inkey',
      keyFile,
      '-nodetach',
      '-econtent_type',
      '1.3.6.1.4.1.311.2.1.4',
      '-md',
      'sha256',
      '-outform',
      'DER',
      '-binary',
      '-out',
      outFile,
    ];
    if (credentials.chainPem) {
      const chainFile = path.join(tmpDir, 'chain.pem');
      fs.writeFileSync(chainFile, credentials.chainPem, 'utf-8');
      args.push('-certfile', chainFile);
    }

    execFileSync('openssl', args, { stdio: ['ignore', 'pipe', 'pipe'] });
    pkcs7Der = fs.readFileSync(outFile);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  // Pad existing PE binary to 8-byte boundary before appending WIN_CERTIFICATE
  const basePadding = (8 - (peBuffer.length % 8)) % 8;
  const certTableOffset = peBuffer.length + basePadding;

  const rawWinCertLen = 8 + pkcs7Der.length;
  const winCertPaddedLen = Math.ceil(rawWinCertLen / 8) * 8;
  const winCertBuf = Buffer.alloc(winCertPaddedLen, 0);
  winCertBuf.writeUInt32LE(winCertPaddedLen, 0); // dwLength
  winCertBuf.writeUInt16LE(WIN_CERT_REVISION_2_0, 4); // wRevision = 0x0200
  winCertBuf.writeUInt16LE(WIN_CERT_TYPE_PKCS_SIGNED_DATA, 6); // wCertificateType = 0x0002
  pkcs7Der.copy(winCertBuf, 8);

  const signedBuffer = Buffer.concat([peBuffer, Buffer.alloc(basePadding, 0), winCertBuf]);
  signedBuffer.writeUInt32LE(certTableOffset, certEntryOffset);
  signedBuffer.writeUInt32LE(winCertPaddedLen, certEntryOffset + 4);

  const newChecksum = recomputeChecksumFn(signedBuffer, checksumOffset);
  signedBuffer.writeUInt32LE(newChecksum, checksumOffset);

  return {
    signedBuffer,
    info: {
      signed: true,
      authenticodeSha256: authenticodeDigest.toString('hex'),
      certTableOffset,
      certTableSize: winCertPaddedLen,
      publisherSubject: readCertSubject(credentials.certPem),
    },
  };
}

export function inspectPeAuthenticodeSignature(peBuffer: Buffer): PeAuthenticodeInfo {
  if (peBuffer.length < 0x140) {
    return { signed: false, authenticodeSha256: '', certTableOffset: 0, certTableSize: 0 };
  }
  const peOffset = peBuffer.readUInt32LE(0x3c);
  if (peOffset !== 0x80) {
    return { signed: false, authenticodeSha256: '', certTableOffset: 0, certTableSize: 0 };
  }
  const certEntryOffset = peOffset + 24 + 0x70 + 4 * 8;
  const certTableOffset = peBuffer.readUInt32LE(certEntryOffset);
  const certTableSize = peBuffer.readUInt32LE(certEntryOffset + 4);
  if (
    certTableOffset <= 0 ||
    certTableSize < 16 ||
    certTableOffset + certTableSize > peBuffer.length
  ) {
    return { signed: false, authenticodeSha256: '', certTableOffset: 0, certTableSize: 0 };
  }

  const dwLength = peBuffer.readUInt32LE(certTableOffset);
  const wRevision = peBuffer.readUInt16LE(certTableOffset + 4);
  const wCertificateType = peBuffer.readUInt16LE(certTableOffset + 6);
  const valid =
    dwLength <= certTableSize &&
    wRevision === WIN_CERT_REVISION_2_0 &&
    wCertificateType === WIN_CERT_TYPE_PKCS_SIGNED_DATA;

  return {
    signed: valid,
    authenticodeSha256: computePeAuthenticodeSha256(peBuffer).toString('hex'),
    certTableOffset,
    certTableSize,
  };
}
