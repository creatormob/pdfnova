import {
  PDFArray,
  PDFContext,
  PDFDict,
  PDFDocument,
  PDFHexString,
  PDFName,
  PDFNumber,
  PDFRawStream,
  PDFRef,
  PDFString,
} from 'pdf-lib';

/**
 * Pure TypeScript implementation of the PDF Standard Security Handler
 * (ISO 32000-1 §7.6.3, Version 2, Revision 3, 128-bit RC4 encryption).
 * Operates completely locally in browser or Node with zero native dependencies.
 */

const PADDING = new Uint8Array([
  0x28, 0xbf, 0x4e, 0x5e, 0x4e, 0x75, 0x8a, 0x41,
  0x64, 0x00, 0x4e, 0x56, 0xff, 0xfa, 0x01, 0x08,
  0x2e, 0x2e, 0x00, 0xb6, 0xd0, 0x68, 0x3e, 0x80,
  0x2f, 0x0c, 0xa9, 0xfe, 0x64, 0x53, 0x69, 0x7a,
]);

// Compact, RFC 1321 compliant MD5 implementation returning 16-byte Uint8Array
function md5(input: Uint8Array): Uint8Array {
  const s = [
    7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22,
    5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20,
    4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23,
    6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21,
  ];
  const K = new Uint32Array(64);
  for (let i = 0; i < 64; i++) {
    K[i] = Math.floor(Math.abs(Math.sin(i + 1)) * 0x100000000) >>> 0;
  }

  const origBitLen = input.length * 8;
  const padLen = ((56 - ((input.length + 1) % 64)) + 64) % 64;
  const totalLen = input.length + 1 + padLen + 8;
  const msg = new Uint8Array(totalLen);
  msg.set(input, 0);
  msg[input.length] = 0x80;

  const view = new DataView(msg.buffer);
  view.setUint32(totalLen - 8, origBitLen >>> 0, true);
  view.setUint32(totalLen - 4, Math.floor(origBitLen / 0x100000000) >>> 0, true);

  let a0 = 0x67452301;
  let b0 = 0xefcdab89;
  let c0 = 0x98badcfe;
  let d0 = 0x10325476;

  const M = new Uint32Array(16);
  for (let offset = 0; offset < totalLen; offset += 64) {
    for (let j = 0; j < 16; j++) {
      M[j] = view.getUint32(offset + j * 4, true);
    }

    let A = a0;
    let B = b0;
    let C = c0;
    let D = d0;

    for (let i = 0; i < 64; i++) {
      let F: number;
      let g: number;
      if (i < 16) {
        F = (B & C) | (~B & D);
        g = i;
      } else if (i < 32) {
        F = (D & B) | (~D & C);
        g = (5 * i + 1) % 16;
      } else if (i < 48) {
        F = B ^ C ^ D;
        g = (3 * i + 5) % 16;
      } else {
        F = C ^ (B | ~D);
        g = (7 * i) % 16;
      }
      F = (F + A + K[i] + M[g]) >>> 0;
      A = D;
      D = C;
      C = B;
      const rot = s[i];
      B = (B + ((F << rot) | (F >>> (32 - rot)))) >>> 0;
    }

    a0 = (a0 + A) >>> 0;
    b0 = (b0 + B) >>> 0;
    c0 = (c0 + C) >>> 0;
    d0 = (d0 + D) >>> 0;
  }

  const out = new Uint8Array(16);
  const outView = new DataView(out.buffer);
  outView.setUint32(0, a0, true);
  outView.setUint32(4, b0, true);
  outView.setUint32(8, c0, true);
  outView.setUint32(12, d0, true);
  return out;
}

function rc4(key: Uint8Array, data: Uint8Array): Uint8Array {
  const S = new Uint8Array(256);
  for (let i = 0; i < 256; i++) S[i] = i;
  let j = 0;
  for (let i = 0; i < 256; i++) {
    j = (j + S[i] + key[i % key.length]) & 0xff;
    const tmp = S[i];
    S[i] = S[j];
    S[j] = tmp;
  }
  const out = new Uint8Array(data.length);
  let i = 0;
  j = 0;
  for (let k = 0; k < data.length; k++) {
    i = (i + 1) & 0xff;
    j = (j + S[i]) & 0xff;
    const tmp = S[i];
    S[i] = S[j];
    S[j] = tmp;
    out[k] = data[k] ^ S[(S[i] + S[j]) & 0xff];
  }
  return out;
}

function padPassword(password: string): Uint8Array {
  const raw = new Uint8Array(32);
  const bytes = new TextEncoder().encode(password);
  const len = Math.min(bytes.length, 32);
  raw.set(bytes.subarray(0, len), 0);
  if (len < 32) {
    raw.set(PADDING.subarray(0, 32 - len), len);
  }
  return raw;
}

function concatBytes(...chunks: Uint8Array[]): Uint8Array {
  const total = chunks.reduce((sum, c) => sum + c.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.length;
  }
  return out;
}

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase();
}

function computeOwnerValue(userPassword: string, ownerPassword: string): Uint8Array {
  const ownerPadded = padPassword(ownerPassword || userPassword);
  let hash = md5(ownerPadded);
  // Revision 3: run MD5 50 additional times on the 16-byte key
  for (let i = 0; i < 50; i++) {
    hash = md5(hash);
  }
  const key = hash.subarray(0, 16);
  let encrypted = rc4(key, padPassword(userPassword));
  for (let i = 1; i <= 19; i++) {
    const iterKey = new Uint8Array(16);
    for (let k = 0; k < 16; k++) iterKey[k] = key[k] ^ i;
    encrypted = rc4(iterKey, encrypted);
  }
  return encrypted;
}

function computeEncryptionKey(
  userPassword: string,
  ownerValue: Uint8Array,
  permissions: number,
  fileId: Uint8Array
): Uint8Array {
  const permBytes = new Uint8Array(4);
  const permView = new DataView(permBytes.buffer);
  permView.setInt32(0, permissions, true);

  let hash = md5(concatBytes(padPassword(userPassword), ownerValue, permBytes, fileId));
  for (let i = 0; i < 50; i++) {
    hash = md5(hash.subarray(0, 16));
  }
  return hash.subarray(0, 16);
}

function computeUserValue(encryptionKey: Uint8Array, fileId: Uint8Array): Uint8Array {
  const hash = md5(concatBytes(PADDING, fileId));
  let encrypted = rc4(encryptionKey, hash);
  for (let i = 1; i <= 19; i++) {
    const iterKey = new Uint8Array(16);
    for (let k = 0; k < 16; k++) iterKey[k] = encryptionKey[k] ^ i;
    encrypted = rc4(iterKey, encrypted);
  }
  // Pad remaining 16 bytes with deterministic non-zero bytes
  const paddingTail = new Uint8Array(16);
  for (let i = 0; i < 16; i++) paddingTail[i] = 0x10 + i;
  return concatBytes(encrypted, paddingTail);
}

function computeObjectKey(
  encryptionKey: Uint8Array,
  objectNumber: number,
  generationNumber: number
): Uint8Array {
  const extra = new Uint8Array(5);
  extra[0] = objectNumber & 0xff;
  extra[1] = (objectNumber >> 8) & 0xff;
  extra[2] = (objectNumber >> 16) & 0xff;
  extra[3] = generationNumber & 0xff;
  extra[4] = (generationNumber >> 8) & 0xff;
  const hash = md5(concatBytes(encryptionKey, extra));
  return hash.subarray(0, Math.min(encryptionKey.length + 5, 16));
}

function generateFileId(): Uint8Array {
  const id = new Uint8Array(16);
  if (typeof globalThis.crypto !== 'undefined' && globalThis.crypto.getRandomValues) {
    globalThis.crypto.getRandomValues(id);
  } else {
    for (let i = 0; i < 16; i++) {
      id[i] = Math.floor(Math.random() * 256);
    }
  }
  return id;
}

function encryptPdfObject(
  obj: unknown,
  objKey: Uint8Array,
  context: PDFContext
): unknown {
  if (obj instanceof PDFHexString) {
    const decoded = obj.asBytes();
    const encrypted = rc4(objKey, decoded);
    return PDFHexString.of(toHex(encrypted));
  }
  if (obj instanceof PDFString) {
    const decoded = obj.asBytes();
    const encrypted = rc4(objKey, decoded);
    return PDFHexString.of(toHex(encrypted));
  }
  if (obj instanceof PDFRawStream) {
    encryptPdfObject(obj.dict, objKey, context);
    const encryptedContents = rc4(objKey, obj.contents);
    return PDFRawStream.of(obj.dict, encryptedContents);
  }
  if (obj instanceof PDFDict) {
    const entries = obj.entries();
    for (const [key, value] of entries) {
      if (value instanceof PDFRef) continue;
      const updated = encryptPdfObject(value, objKey, context);
      if (updated !== value) {
        obj.set(key, updated as never);
      }
    }
    return obj;
  }
  if (obj instanceof PDFArray) {
    for (let i = 0; i < obj.size(); i++) {
      const item = obj.get(i);
      if (item instanceof PDFRef) continue;
      const updated = encryptPdfObject(item, objKey, context);
      if (updated !== item) {
        obj.set(i, updated as never);
      }
    }
    return obj;
  }
  return obj;
}

export interface PdfProtectOptions {
  userPassword: string;
  ownerPassword?: string;
  allowPrint?: boolean;
  allowCopy?: boolean;
}

/**
 * Encrypts a PDFDocument in-place using PDF 1.4 Standard Security Handler (RC4-128)
 * and returns the serialized encrypted PDF bytes (with useObjectStreams: false for broad compatibility).
 */
export async function encryptPdfBytesWithPassword(
  sourceBytes: Uint8Array,
  options: PdfProtectOptions
): Promise<Uint8Array> {
  const { userPassword, ownerPassword, allowPrint = true, allowCopy = true } = options;
  if (!userPassword || userPassword.length === 0) {
    throw new Error('A non-empty password is required to protect the PDF.');
  }

  // First normalize the document with object streams disabled so every indirect object is cleanly encryptable
  const normalizedDoc = await PDFDocument.load(sourceBytes, { ignoreEncryption: true });
  const normalizedBytes = await normalizedDoc.save({ useObjectStreams: false });

  const pdfDoc = await PDFDocument.load(normalizedBytes);
  const context = pdfDoc.context;

  // Compute P permissions bitmask (ISO 32000-1 Table 22)
  // Bits 1-2 must be 0, bits 7-8 = 1, bits 13-32 = 1 -> base = -3904 (0xFFFFF0C0)
  let permissions = -3904;
  if (allowPrint) {
    permissions |= 1 << 2; // Bit 3: Print
    permissions |= 1 << 11; // Bit 12: High-res print
  }
  if (allowCopy) {
    permissions |= 1 << 4; // Bit 5: Copy text/graphics
    permissions |= 1 << 9; // Bit 10: Accessibility copy
  }

  const fileId = generateFileId();
  const effectiveOwner = ownerPassword && ownerPassword.length > 0 ? ownerPassword : `${userPassword}-owner`;
  const ownerValue = computeOwnerValue(userPassword, effectiveOwner);
  const encryptionKey = computeEncryptionKey(userPassword, ownerValue, permissions, fileId);
  const userValue = computeUserValue(encryptionKey, fileId);

  // Encrypt all indirect objects currently in the PDF context
  const indirectObjects = context.enumerateIndirectObjects();
  for (const [ref, obj] of indirectObjects) {
    const objKey = computeObjectKey(encryptionKey, ref.objectNumber, ref.generationNumber);
    const encryptedObj = encryptPdfObject(obj, objKey, context);
    if (encryptedObj !== obj) {
      context.assign(ref, encryptedObj as never);
    }
  }

  // Register the /Encrypt dictionary (unencrypted itself)
  const encryptDict = context.obj({
    Filter: PDFName.of('Standard'),
    V: PDFNumber.of(2),
    R: PDFNumber.of(3),
    Length: PDFNumber.of(128),
    P: PDFNumber.of(permissions),
    O: PDFHexString.of(toHex(ownerValue)),
    U: PDFHexString.of(toHex(userValue)),
  });
  const encryptRef = context.register(encryptDict);

  // Attach /Encrypt and /ID to trailer
  context.trailerInfo.Encrypt = encryptRef;
  const idHex = PDFHexString.of(toHex(fileId));
  context.trailerInfo.ID = context.obj([idHex, idHex]);

  return pdfDoc.save({ useObjectStreams: false });
}
