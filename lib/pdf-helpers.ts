export const MAX_FREE_FILE_SIZE_BYTES = 50 * 1024 * 1024; // 50 MB

export type AllowedFileKind = 'pdf' | 'jpg' | 'png' | 'docx';

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '0 B';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  const units = ['KB', 'MB', 'GB'];
  let value = bytes / 1024;
  let unitIndex = 0;
  while (value >= 1024 && unitIndex < units.length - 1) {
    value /= 1024;
    unitIndex += 1;
  }
  return `${value.toFixed(value >= 100 ? 0 : value >= 10 ? 1 : 2)} ${units[unitIndex]}`;
}

export function validateUploadedFile(
  file: { name: string; size: number; type: string },
  allowedKinds: AllowedFileKind[],
  maxBytes: number = MAX_FREE_FILE_SIZE_BYTES
): { valid: boolean; error?: string; detectedKind?: AllowedFileKind } {
  if (!file || !file.name) {
    return { valid: false, error: 'Invalid file object provided.' };
  }

  if (file.size <= 0) {
    return { valid: false, error: `"${file.name}" is empty (0 bytes).` };
  }

  if (file.size > maxBytes) {
    return {
      valid: false,
      error: `"${file.name}" (${formatFileSize(file.size)}) exceeds the ${formatFileSize(maxBytes)} free-plan file size limit.`,
    };
  }

  const lowerName = file.name.toLowerCase();
  const mime = (file.type || '').toLowerCase();

  let detectedKind: AllowedFileKind | undefined;
  if (lowerName.endsWith('.pdf') || mime === 'application/pdf') {
    detectedKind = 'pdf';
  } else if (
    lowerName.endsWith('.jpg') ||
    lowerName.endsWith('.jpeg') ||
    mime === 'image/jpeg' ||
    mime === 'image/jpg'
  ) {
    detectedKind = 'jpg';
  } else if (lowerName.endsWith('.png') || mime === 'image/png') {
    detectedKind = 'png';
  } else if (
    lowerName.endsWith('.docx') ||
    mime === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ) {
    detectedKind = 'docx';
  }

  if (!detectedKind || !allowedKinds.includes(detectedKind)) {
    const expected = allowedKinds.map((k) => `.${k.toUpperCase()}`).join(', ');
    return {
      valid: false,
      error: `"${file.name}" is not a supported file type. Please upload ${expected}.`,
    };
  }

  return { valid: true, detectedKind };
}

export function hasPdfMagicHeader(bytes: Uint8Array): boolean {
  if (bytes.length < 5) return false;
  const searchLimit = Math.min(bytes.length - 4, 1024);
  for (let i = 0; i <= searchLimit; i++) {
    if (
      bytes[i] === 0x25 && // %
      bytes[i + 1] === 0x50 && // P
      bytes[i + 2] === 0x44 && // D
      bytes[i + 3] === 0x46 && // F
      bytes[i + 4] === 0x2d // -
    ) {
      return true;
    }
  }
  return false;
}

export function hasJpegMagicHeader(bytes: Uint8Array): boolean {
  return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
}

export function hasPngMagicHeader(bytes: Uint8Array): boolean {
  return (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  );
}

export function hasZipMagicHeader(bytes: Uint8Array): boolean {
  return (
    bytes.length >= 4 &&
    bytes[0] === 0x50 &&
    bytes[1] === 0x4b &&
    (bytes[2] === 0x03 || bytes[2] === 0x05 || bytes[2] === 0x07) &&
    (bytes[3] === 0x04 || bytes[3] === 0x06 || bytes[3] === 0x08)
  );
}

/**
 * Parses comma-separated PDF page ranges such as "1-3, 5, 7-9".
 * Each comma-separated segment produces one group of 1-based page numbers.
 */
export function parsePageRanges(
  input: string,
  totalPages: number
): { ranges: number[][]; error?: string } {
  if (totalPages < 1) {
    return { ranges: [], error: 'Document has no pages.' };
  }
  const trimmed = input.trim();
  if (!trimmed) {
    return { ranges: [], error: 'Please enter at least one page number or range (e.g., 1-3, 4-6).' };
  }

  const segments = trimmed.split(',').map((s) => s.trim()).filter(Boolean);
  if (segments.length === 0) {
    return { ranges: [], error: 'Please enter a valid page range.' };
  }

  const ranges: number[][] = [];

  for (const segment of segments) {
    if (/^\d+$/.test(segment)) {
      const page = Number.parseInt(segment, 10);
      if (page < 1 || page > totalPages) {
        return {
          ranges: [],
          error: `Page ${page} is out of bounds. This document has ${totalPages} page${totalPages === 1 ? '' : 's'}.`,
        };
      }
      ranges.push([page]);
    } else if (/^\d+\s*-\s*\d+$/.test(segment)) {
      const [startRaw, endRaw] = segment.split('-').map((n) => Number.parseInt(n.trim(), 10));
      if (startRaw < 1 || endRaw < 1 || startRaw > totalPages || endRaw > totalPages) {
        return {
          ranges: [],
          error: `Range "${segment}" exceeds document length (${totalPages} pages).`,
        };
      }
      if (startRaw > endRaw) {
        return {
          ranges: [],
          error: `Invalid range "${segment}": start page must be less than or equal to end page.`,
        };
      }
      const group: number[] = [];
      for (let p = startRaw; p <= endRaw; p++) {
        group.push(p);
      }
      ranges.push(group);
    } else {
      return {
        ranges: [],
        error: `Invalid range syntax "${segment}". Use formats like "1-3, 5, 7-9".`,
      };
    }
  }

  return { ranges };
}

/**
 * Parses a page selection string into a sorted deduplicated list of 1-based page numbers.
 */
export function parsePageSelection(
  input: string,
  totalPages: number
): { pages: number[]; error?: string } {
  const { ranges, error } = parsePageRanges(input, totalPages);
  if (error) return { pages: [], error };
  const set = new Set<number>();
  for (const group of ranges) {
    for (const p of group) set.add(p);
  }
  return { pages: Array.from(set).sort((a, b) => a - b) };
}

export function sanitizeFilename(originalName: string, suffix: string, extension: string): string {
  const base = originalName
    .replace(/\.[^.]+$/, '')
    .replace(/[^a-zA-Z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
  const safeBase = base || 'document';
  const cleanExt = extension.replace(/^\./, '');
  const cleanSuffix = suffix ? `-${suffix}` : '';
  return `${safeBase}${cleanSuffix}.${cleanExt}`;
}

export function calculateCompressionStats(
  originalBytes: number,
  outputBytes: number
): { savedBytes: number; percentSaved: number; smaller: boolean } {
  if (originalBytes <= 0) {
    return { savedBytes: 0, percentSaved: 0, smaller: false };
  }
  const savedBytes = originalBytes - outputBytes;
  const percentSaved = Math.round((savedBytes / originalBytes) * 1000) / 10;
  return {
    savedBytes,
    percentSaved,
    smaller: outputBytes < originalBytes,
  };
}
