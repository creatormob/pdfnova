import type {
  AnalyzedDocument,
  AnalyzedPage,
  HeadingBlock,
  ImageBlock,
  LayoutElement,
  ParagraphBlock,
  RawExtractedImage,
  RawLinkAnnotation,
  RawPdfPageData,
  RawTextSpan,
  StyledTextRun,
  TableBlock,
  TableCellModel,
  TextAlignment,
} from './types';

interface TextSegment {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  baselineY: number;
  fontSize: number;
  spans: RawTextSpan[];
  text: string;
  linkUrl?: string;
}

interface PositionedItem {
  kind: 'segment' | 'image';
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  segment?: TextSegment;
  image?: RawExtractedImage;
}

interface VerticalBand {
  y0: number;
  y1: number;
  items: PositionedItem[];
}

interface ColumnPartition {
  x0: number;
  x1: number;
  items: PositionedItem[];
}

const URL_REGEX = /(https?:\/\/[^\s<>()]+|www\.[^\s<>()]+)/gi;
const BULLET_PREFIX_REGEX = /^(?:[•●▪◦‣⁃–—*-]|\d+[.)]|[a-zA-Z][.)])\s+/;

export function inferFontStyle(
  fontName: string,
  fontFamily?: string
): { bold: boolean; italic: boolean; cleanFamily: string } {
  const combined = `${fontName || ''} ${fontFamily || ''}`;
  const bold = /(bold|black|heavy|semibold|demi|extrabold|medi(?:um)?|bd\b|-b\b|_b\b)/i.test(
    combined
  );
  const italic = /(italic|oblique|slanted|-it\b|_it\b|ital)/i.test(combined);

  let cleanFamily = (fontFamily || fontName || 'Calibri')
    .replace(/^[A-Z]{6}\+/, '')
    .replace(/[-_,](Bold|Italic|Oblique|Regular|Medium|SemiBold|Light|Roman|MT|PS)+/gi, '')
    .replace(/sans-serif/i, 'Calibri')
    .replace(/serif/i, 'Georgia')
    .replace(/monospace/i, 'Consolas')
    .trim();

  if (!cleanFamily || cleanFamily.length < 2 || /^g_d\d+_f\d+$/i.test(cleanFamily)) {
    cleanFamily = 'Calibri';
  }
  if (/helvetica|arial/i.test(cleanFamily)) cleanFamily = 'Arial';
  else if (/times/i.test(cleanFamily)) cleanFamily = 'Times New Roman';
  else if (/courier/i.test(cleanFamily)) cleanFamily = 'Courier New';

  return { bold, italic, cleanFamily };
}

function normalizeForHeaderMatch(text: string): string {
  return text
    .replace(/\b\d+\b/g, '#')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

function computeMedian(values: number[], fallback: number): number {
  if (values.length === 0) return fallback;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

function findOverlappingLink(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  links: RawLinkAnnotation[]
): string | undefined {
  if (links.length === 0) return undefined;
  const cx = (x0 + x1) / 2;
  const cy = (y0 + y1) / 2;
  for (const link of links) {
    const lx0 = link.x - 3;
    const ly0 = link.y - 3;
    const lx1 = link.x + link.width + 3;
    const ly1 = link.y + link.height + 3;
    if (cx >= lx0 && cx <= lx1 && cy >= ly0 && cy <= ly1) {
      return link.url;
    }
    // Check area overlap for wide spans covering a link rect
    const ox = Math.max(0, Math.min(x1, lx1) - Math.max(x0, lx0));
    const oy = Math.max(0, Math.min(y1, ly1) - Math.max(y0, ly0));
    if (ox > 4 && oy > 2) {
      return link.url;
    }
  }
  return undefined;
}

/**
 * Groups individual PDF text items into horizontal TextSegments WITHOUT merging across
 * column gutters or card boundaries.
 */
function buildTextSegments(spans: RawTextSpan[], links: RawLinkAnnotation[]): TextSegment[] {
  const cleanSpans = spans
    .filter((s) => s.str && s.str.replace(/\u0000/g, '').length > 0)
    .map((s) => ({
      ...s,
      str: s.str.replace(/\u0000/g, ''),
      fontSize: Math.max(6, Math.min(72, s.fontSize || s.height || 11)),
      height: Math.max(6, s.height || s.fontSize || 11),
      width: Math.max(0, s.width),
    }));

  if (cleanSpans.length === 0) return [];

  // Sort primarily by top Y (with slight tolerance handled during line clustering), then by X
  const sorted = [...cleanSpans].sort((a, b) => {
    const dy = a.y - b.y;
    if (Math.abs(dy) > Math.min(a.fontSize, b.fontSize) * 0.45) return dy;
    return a.x - b.x;
  });

  // Step 1: Cluster into baseline rows (same Y within 0.45 * fontSize)
  const rows: RawTextSpan[][] = [];
  for (const span of sorted) {
    let placed = false;
    for (let i = rows.length - 1; i >= Math.max(0, rows.length - 6); i--) {
      const row = rows[i];
      const refY = row[0].y;
      const refSize = Math.max(row[0].fontSize, span.fontSize);
      if (Math.abs(span.y - refY) <= refSize * 0.48) {
        row.push(span);
        placed = true;
        break;
      }
    }
    if (!placed) {
      rows.push([span]);
    }
  }

  // Step 2: Within each row, sort left-to-right and split into separate segments whenever
  // there is a clear horizontal gutter (prevents merging separate columns/cards/table cells!)
  const segments: TextSegment[] = [];
  for (const row of rows) {
    row.sort((a, b) => a.x - b.x);

    let currentGroup: RawTextSpan[] = [];
    const flushGroup = () => {
      if (currentGroup.length === 0) return;
      const joinedText = joinSpansToString(currentGroup).trim();
      if (!joinedText) {
        currentGroup = [];
        return;
      }
      const x0 = Math.min(...currentGroup.map((s) => s.x));
      const x1 = Math.max(...currentGroup.map((s) => s.x + Math.max(s.width, s.fontSize * 0.4)));
      const y0 = Math.min(...currentGroup.map((s) => s.y));
      const y1 = Math.max(...currentGroup.map((s) => s.y + s.height));
      const maxFont = Math.max(...currentGroup.map((s) => s.fontSize));
      const linkUrl = findOverlappingLink(x0, y0, x1, y1, links);

      segments.push({
        x0,
        x1,
        y0,
        y1,
        baselineY: y0,
        fontSize: maxFont,
        spans: currentGroup,
        text: joinedText,
        linkUrl,
      });
      currentGroup = [];
    };

    for (const span of row) {
      if (currentGroup.length === 0) {
        currentGroup.push(span);
        continue;
      }
      const prev = currentGroup[currentGroup.length - 1];
      const prevEnd = prev.x + prev.width;
      const gap = span.x - prevEnd;
      const refFont = Math.max(prev.fontSize, span.fontSize);
      // Horizontal gap threshold: keep normal inter-word spaces together, split column/table gutters
      const maxWordGap = Math.max(refFont * 1.4, 14);
      if (gap > maxWordGap) {
        flushGroup();
      }
      currentGroup.push(span);
    }
    flushGroup();
  }

  segments.sort((a, b) => (Math.abs(a.y0 - b.y0) > 2 ? a.y0 - b.y0 : a.x0 - b.x0));
  return segments;
}

function joinSpansToString(spans: RawTextSpan[]): string {
  let out = '';
  for (let i = 0; i < spans.length; i++) {
    const cur = spans[i];
    if (i > 0) {
      const prev = spans[i - 1];
      const gap = cur.x - (prev.x + prev.width);
      const spaceThreshold = Math.max(Math.min(prev.fontSize, cur.fontSize) * 0.16, 1.4);
      if (
        gap > spaceThreshold &&
        !out.endsWith(' ') &&
        !cur.str.startsWith(' ') &&
        !/^[.,;:!?)\]]/.test(cur.str)
      ) {
        out += ' ';
      }
    }
    out += cur.str;
  }
  return out.replace(/[ \t]{2,}/g, ' ');
}

/**
 * Converts a group of RawTextSpans into normalized StyledTextRuns, splitting inline URLs
 * and applying overlapping PDF link annotations.
 */
function spansToStyledRuns(
  spans: RawTextSpan[],
  links: RawLinkAnnotation[],
  fallbackLinkUrl?: string
): StyledTextRun[] {
  const rawRuns: StyledTextRun[] = [];

  for (let i = 0; i < spans.length; i++) {
    const s = spans[i];
    const spanLink =
      findOverlappingLink(s.x, s.y, s.x + s.width, s.y + s.height, links) ?? fallbackLinkUrl;

    let prefixSpace = '';
    if (i > 0) {
      const prev = spans[i - 1];
      const gap = s.x - (prev.x + prev.width);
      const spaceThreshold = Math.max(Math.min(prev.fontSize, s.fontSize) * 0.16, 1.4);
      const prevText = rawRuns[rawRuns.length - 1]?.text ?? '';
      if (
        gap > spaceThreshold &&
        !prevText.endsWith(' ') &&
        !s.str.startsWith(' ') &&
        !/^[.,;:!?)\]]/.test(s.str)
      ) {
        prefixSpace = ' ';
      }
    }

    const text = `${prefixSpace}${s.str}`;
    if (!text) continue;

    const prevRun = rawRuns[rawRuns.length - 1];
    const roundedSize = Math.round(s.fontSize * 2) / 2;
    if (
      prevRun &&
      prevRun.bold === s.bold &&
      prevRun.italic === s.italic &&
      Math.abs(prevRun.fontSizePt - roundedSize) <= 0.5 &&
      prevRun.fontFamily === s.fontFamily &&
      prevRun.colorHex === s.colorHex &&
      prevRun.linkUrl === spanLink
    ) {
      prevRun.text += text;
    } else {
      rawRuns.push({
        text,
        fontSizePt: roundedSize,
        fontFamily: s.fontFamily || 'Calibri',
        bold: s.bold,
        italic: s.italic,
        colorHex: s.colorHex,
        linkUrl: spanLink,
      });
    }
  }

  // Split plain-text URLs into clickable link runs when no PDF annotation was attached
  const finalRuns: StyledTextRun[] = [];
  for (const run of rawRuns) {
    if (run.linkUrl) {
      finalRuns.push(run);
      continue;
    }
    URL_REGEX.lastIndex = 0;
    let lastIndex = 0;
    let match: RegExpExecArray | null;
    let matchedAny = false;
    while ((match = URL_REGEX.exec(run.text)) !== null) {
      matchedAny = true;
      if (match.index > lastIndex) {
        finalRuns.push({ ...run, text: run.text.slice(lastIndex, match.index) });
      }
      const rawUrl = match[0].replace(/[.,;:!?)]+$/, '');
      const trailingPunct = match[0].slice(rawUrl.length);
      const href = /^https?:\/\//i.test(rawUrl) ? rawUrl : `https://${rawUrl}`;
      finalRuns.push({ ...run, text: rawUrl, linkUrl: href });
      if (trailingPunct) {
        finalRuns.push({ ...run, text: trailingPunct });
      }
      lastIndex = match.index + match[0].length;
    }
    if (!matchedAny) {
      finalRuns.push(run);
    } else if (lastIndex < run.text.length) {
      finalRuns.push({ ...run, text: run.text.slice(lastIndex) });
    }
  }

  return finalRuns.filter((r) => r.text.length > 0);
}

/**
 * Detects repeating header and footer lines across multi-page documents.
 */
function detectRepeatingHeadersAndFooters(
  pages: RawPdfPageData[],
  pageSegments: TextSegment[][]
): { headerKeys: Set<string>; footerKeys: Set<string> } {
  const headerKeys = new Set<string>();
  const footerKeys = new Set<string>();
  if (pages.length < 2) return { headerKeys, footerKeys };

  const headerCounts = new Map<string, number>();
  const footerCounts = new Map<string, number>();

  pages.forEach((page, idx) => {
    const topCutoff = page.heightPt * 0.1;
    const bottomCutoff = page.heightPt * 0.9;
    const seenHeader = new Set<string>();
    const seenFooter = new Set<string>();

    for (const seg of pageSegments[idx]) {
      const key = normalizeForHeaderMatch(seg.text);
      if (!key || key.length > 110) continue;
      if (seg.y1 <= topCutoff && !seenHeader.has(key)) {
        seenHeader.add(key);
        headerCounts.set(key, (headerCounts.get(key) ?? 0) + 1);
      } else if (seg.y0 >= bottomCutoff && !seenFooter.has(key)) {
        seenFooter.add(key);
        footerCounts.set(key, (footerCounts.get(key) ?? 0) + 1);
      }
    }
  });

  const minPages = Math.max(2, Math.ceil(pages.length * 0.5));
  for (const [k, count] of headerCounts.entries()) {
    if (count >= minPages) headerKeys.add(k);
  }
  for (const [k, count] of footerCounts.entries()) {
    if (count >= minPages) footerKeys.add(k);
  }

  return { headerKeys, footerKeys };
}

/**
 * Detects horizontal X-column partitions (XY-Cut) inside a vertical band.
 * Returns null if items belong to a single column, or an ordered array of columns if >= 2 clean gutters exist.
 */
function partitionIntoColumns(
  items: PositionedItem[],
  contentLeft: number,
  contentRight: number
): ColumnPartition[] | null {
  if (items.length < 2) return null;
  const contentWidth = Math.max(100, contentRight - contentLeft);

  // If any single item spans > 72% of the content width, this band cannot be split cleanly at this level
  const hasFullWidthSpan = items.some((it) => it.x1 - it.x0 > contentWidth * 0.72);
  if (hasFullWidthSpan) return null;

  // Project horizontal intervals [x0, x1] and merge overlapping intervals
  const intervals = items
    .map((it) => ({ x0: it.x0, x1: it.x1 }))
    .sort((a, b) => a.x0 - b.x0);

  const merged: { x0: number; x1: number }[] = [];
  const minGutter = Math.max(14, contentWidth * 0.022);

  for (const iv of intervals) {
    if (merged.length === 0) {
      merged.push({ ...iv });
      continue;
    }
    const last = merged[merged.length - 1];
    if (iv.x0 <= last.x1 + minGutter) {
      last.x1 = Math.max(last.x1, iv.x1);
    } else {
      merged.push({ ...iv });
    }
  }

  if (merged.length < 2 || merged.length > 6) return null;

  const columns: ColumnPartition[] = merged.map((m) => ({
    x0: m.x0,
    x1: m.x1,
    items: [],
  }));

  for (const item of items) {
    const cx = (item.x0 + item.x1) / 2;
    let bestCol = 0;
    let bestDist = Infinity;
    for (let c = 0; c < columns.length; c++) {
      const col = columns[c];
      if (cx >= col.x0 - minGutter && cx <= col.x1 + minGutter) {
        bestCol = c;
        bestDist = 0;
        break;
      }
      const dist = Math.min(Math.abs(cx - col.x0), Math.abs(cx - col.x1));
      if (dist < bestDist) {
        bestDist = dist;
        bestCol = c;
      }
    }
    columns[bestCol].items.push(item);
  }

  const nonEmpty = columns.filter((c) => c.items.length > 0);
  if (nonEmpty.length < 2) return null;
  return nonEmpty;
}

/**
 * Splits a page's positioned items into horizontal bands whenever vertical whitespace
 * or full-width elements separate distinct layout regions (e.g., Title -> 3 Cards -> Footer note).
 */
function segmentIntoVerticalBands(
  items: PositionedItem[],
  contentLeft: number,
  contentRight: number,
  bodyFontSize: number
): VerticalBand[] {
  if (items.length === 0) return [];
  const contentWidth = Math.max(100, contentRight - contentLeft);
  const sorted = [...items].sort((a, b) => (Math.abs(a.y0 - b.y0) > 1 ? a.y0 - b.y0 : a.x0 - b.x0));

  const bands: VerticalBand[] = [];
  let cur: VerticalBand | null = null;

  const flush = () => {
    if (cur && cur.items.length > 0) bands.push(cur);
    cur = null;
  };

  for (const item of sorted) {
    const isWide = item.x1 - item.x0 > contentWidth * 0.68;
    if (!cur) {
      cur = { y0: item.y0, y1: item.y1, items: [item] };
      continue;
    }

    const prevIsSingleWide =
      cur.items.length === 1 && cur.items[0].x1 - cur.items[0].x0 > contentWidth * 0.68;
    const verticalGap = item.y0 - cur.y1;

    // Start a new band if:
    // 1. Transitioning to or from a full-width header/banner element with vertical clearance
    // 2. There is a clear section-level vertical gap (or an image starts a distinct band)
    const sectionGapThreshold = Math.max(bodyFontSize * 1.65, 18);
    if (
      (isWide && verticalGap > 2) ||
      (prevIsSingleWide && !isWide && verticalGap > 2) ||
      verticalGap > sectionGapThreshold
    ) {
      flush();
      cur = { y0: item.y0, y1: item.y1, items: [item] };
      continue;
    }

    cur.items.push(item);
    cur.y0 = Math.min(cur.y0, item.y0);
    cur.y1 = Math.max(cur.y1, item.y1);
  }
  flush();

  return bands;
}

function inferAlignment(
  x0: number,
  x1: number,
  containerLeft: number,
  containerRight: number
): TextAlignment {
  const containerWidth = Math.max(40, containerRight - containerLeft);
  const itemWidth = x1 - x0;
  // Wide lines filling >= 78% of container are standard left-aligned prose
  if (itemWidth >= containerWidth * 0.78) return 'left';

  const leftSpace = Math.max(0, x0 - containerLeft);
  const rightSpace = Math.max(0, containerRight - x1);

  if (leftSpace > 16 && rightSpace > 16 && Math.abs(leftSpace - rightSpace) <= Math.max(22, containerWidth * 0.08)) {
    return 'center';
  }
  if (leftSpace > containerWidth * 0.45 && rightSpace <= Math.max(20, containerWidth * 0.06)) {
    return 'right';
  }
  return 'left';
}

/**
 * Reconstructs ordered LayoutElements (headings, reflowed paragraphs, images) within a single
 * column or single-column band.
 */
function buildSingleColumnElements(
  items: PositionedItem[],
  containerLeft: number,
  containerRight: number,
  bodyFontSize: number,
  links: RawLinkAnnotation[],
  stats: { links: number; images: number }
): LayoutElement[] {
  if (items.length === 0) return [];
  const sorted = [...items].sort((a, b) => (Math.abs(a.y0 - b.y0) > 2 ? a.y0 - b.y0 : a.x0 - b.x0));
  const containerWidth = Math.max(60, containerRight - containerLeft);

  const elements: LayoutElement[] = [];
  let pendingLines: TextSegment[] = [];

  const flushParagraph = (nextY0?: number) => {
    if (pendingLines.length === 0) return;

    const first = pendingLines[0];
    const last = pendingLines[pendingLines.length - 1];
    const maxFont = Math.max(...pendingLines.map((l) => l.fontSize));
    const allBold = pendingLines.every((l) => l.spans.every((s) => s.bold || !s.str.trim()));
    const combinedText = pendingLines.map((l) => l.text).join(' ').trim();

    // Combine spans across wrapped lines with clean space joins
    const mergedSpans: RawTextSpan[] = [];
    for (let li = 0; li < pendingLines.length; li++) {
      const line = pendingLines[li];
      if (li > 0 && mergedSpans.length > 0) {
        const prev = mergedSpans[mergedSpans.length - 1];
        if (!prev.str.endsWith(' ') && !prev.str.endsWith('-')) {
          mergedSpans.push({
            ...prev,
            str: ' ',
            x: prev.x + prev.width,
            width: prev.fontSize * 0.25,
          });
        }
      }
      for (const sp of line.spans) {
        mergedSpans.push(sp);
      }
    }

    const runs = spansToStyledRuns(mergedSpans, links, first.linkUrl);
    for (const r of runs) {
      if (r.linkUrl) stats.links++;
    }

    const minX0 = Math.min(...pendingLines.map((l) => l.x0));
    const maxX1 = Math.max(...pendingLines.map((l) => l.x1));
    const alignment = inferAlignment(minX0, maxX1, containerLeft, containerRight);
    const spaceAfterPt =
      nextY0 !== undefined ? Math.max(4, Math.min(18, Math.round(nextY0 - last.y1))) : 6;

    // Heading classification based on relative font scale and bold typography
    const sizeRatio = maxFont / Math.max(8, bodyFontSize);
    const isShortTitle = combinedText.length <= 140 && pendingLines.length <= 3;
    const isBullet = BULLET_PREFIX_REGEX.test(combinedText);

    if (!isBullet && isShortTitle && sizeRatio >= 1.55) {
      const heading: HeadingBlock = {
        kind: 'heading',
        level: 1,
        runs,
        alignment,
        spaceBeforePt: elements.length === 0 ? 0 : 12,
        spaceAfterPt: Math.max(6, spaceAfterPt),
      };
      elements.push(heading);
    } else if (!isBullet && isShortTitle && (sizeRatio >= 1.24 || (allBold && sizeRatio >= 1.08 && !combinedText.endsWith('.')))) {
      const heading: HeadingBlock = {
        kind: 'heading',
        level: sizeRatio >= 1.32 ? 2 : 3,
        runs,
        alignment,
        spaceBeforePt: elements.length === 0 ? 2 : 10,
        spaceAfterPt: Math.max(4, spaceAfterPt),
      };
      elements.push(heading);
    } else {
      const indentLeftPt =
        alignment === 'left' && minX0 - containerLeft > 12
          ? Math.min(48, Math.round(minX0 - containerLeft))
          : 0;
      const para: ParagraphBlock = {
        kind: 'paragraph',
        runs,
        alignment,
        indentLeftPt,
        isBullet,
        spaceBeforePt: 0,
        spaceAfterPt,
      };
      elements.push(para);
    }

    pendingLines = [];
  };

  for (const item of sorted) {
    if (item.kind === 'image' && item.image) {
      flushParagraph(item.y0);
      const img = item.image;
      const maxWidth = containerWidth;
      const scale = img.width > maxWidth ? maxWidth / img.width : 1;
      const widthPt = Math.max(18, Math.round(img.width * scale));
      const heightPt = Math.max(18, Math.round(img.height * scale));
      const alignment = inferAlignment(img.x, img.x + img.width, containerLeft, containerRight);

      const imgBlock: ImageBlock = {
        kind: 'image',
        bytes: img.bytes,
        type: img.type,
        widthPt,
        heightPt,
        alignment,
        altText: img.isFullPageFallback
          ? `Scanned page content (${img.id})`
          : `Embedded PDF figure (${img.id})`,
      };
      elements.push(imgBlock);
      stats.images++;
      continue;
    }

    const seg = item.segment;
    if (!seg) continue;

    if (pendingLines.length === 0) {
      pendingLines.push(seg);
      continue;
    }

    const prev = pendingLines[pendingLines.length - 1];
    const lineHeight = Math.max(prev.fontSize, seg.fontSize, 10);
    const verticalGap = seg.y0 - prev.y1;
    const fontChanged = Math.abs(seg.fontSize - prev.fontSize) > Math.max(1.5, prev.fontSize * 0.14);
    const prevBold = prev.spans.every((s) => s.bold || !s.str.trim());
    const curBold = seg.spans.every((s) => s.bold || !s.str.trim());
    const boldHeadingTransition = prevBold !== curBold && prev.text.length < 70 && !prev.text.endsWith('.');
    const startsBullet = BULLET_PREFIX_REGEX.test(seg.text);
    const prevShortLine = prev.x1 - prev.x0 < containerWidth * 0.58 && /[.!?:]$/.test(prev.text);
    const alignChanged =
      inferAlignment(prev.x0, prev.x1, containerLeft, containerRight) !==
      inferAlignment(seg.x0, seg.x1, containerLeft, containerRight);

    if (
      verticalGap > lineHeight * 0.72 ||
      fontChanged ||
      boldHeadingTransition ||
      startsBullet ||
      prevShortLine ||
      alignChanged
    ) {
      flushParagraph(seg.y0);
    }

    pendingLines.push(seg);
  }

  flushParagraph();
  return elements;
}

/**
 * Classifies a multi-column band into either:
 * - A real structured Word Data Table (aligned rows x columns, e.g., Feasibility / metrics tables), OR
 * - A Multi-Column / Card layout table (e.g., 3 Proposed Solution cards or 2-column prose sections).
 */
function buildMultiColumnOrTableBlock(
  columns: ColumnPartition[],
  contentWidth: number,
  bodyFontSize: number,
  links: RawLinkAnnotation[],
  stats: { links: number; images: number; tables: number }
): TableBlock {
  // Check if this looks like a row-aligned data table:
  // Multiple rows where text segments in >= 2 columns share the same Y baselines
  const textItems = columns.flatMap((col, colIdx) =>
    col.items
      .filter((it) => it.kind === 'segment' && it.segment)
      .map((it) => ({ colIdx, seg: it.segment! }))
  );
  const hasImagesInColumns = columns.some((c) => c.items.some((it) => it.kind === 'image'));

  // Group text items across columns by Y baseline to see if they form tabular rows
  const rowBands: { y0: number; y1: number; cells: Map<number, TextSegment[]> }[] = [];
  const sortedText = [...textItems].sort((a, b) => a.seg.y0 - b.seg.y0);
  for (const entry of sortedText) {
    let matched = false;
    for (let r = rowBands.length - 1; r >= Math.max(0, rowBands.length - 4); r--) {
      const band = rowBands[r];
      const tol = Math.max(entry.seg.fontSize * 0.85, 9);
      if (entry.seg.y0 <= band.y1 + tol && entry.seg.y1 >= band.y0 - tol) {
        band.y0 = Math.min(band.y0, entry.seg.y0);
        band.y1 = Math.max(band.y1, entry.seg.y1);
        const list = band.cells.get(entry.colIdx) ?? [];
        list.push(entry.seg);
        band.cells.set(entry.colIdx, list);
        matched = true;
        break;
      }
    }
    if (!matched) {
      const cells = new Map<number, TextSegment[]>();
      cells.set(entry.colIdx, [entry.seg]);
      rowBands.push({ y0: entry.seg.y0, y1: entry.seg.y1, cells });
    }
  }

  const rowsWithMultiCols = rowBands.filter((rb) => rb.cells.size >= 2);
  const avgLinesPerCell =
    rowBands.reduce((sum, rb) => {
      let cSum = 0;
      rb.cells.forEach((segs) => (cSum += segs.length));
      return sum + cSum / Math.max(1, rb.cells.size);
    }, 0) / Math.max(1, rowBands.length);

  // Heuristic for true Data Table vs Card / Multi-Column Prose:
  // Data tables have >= 2 aligned multi-column rows, concise cells (<= 2.2 lines/cell avg), and no large embedded images
  const isDataTable =
    !hasImagesInColumns &&
    rowsWithMultiCols.length >= 2 &&
    rowBands.length >= 2 &&
    avgLinesPerCell <= 2.3 &&
    rowsWithMultiCols.length / rowBands.length >= 0.65;

  // Compute proportional column widths summing cleanly to contentWidth
  const rawWidths = columns.map((c) => Math.max(48, c.x1 - c.x0 + 14));
  const rawSum = rawWidths.reduce((a, b) => a + b, 0);
  const colWidthsPt = rawWidths.map((w) => Math.max(45, Math.round((w / rawSum) * contentWidth)));

  // Normalize rounding error onto widest column
  const widthDiff = Math.round(contentWidth) - colWidthsPt.reduce((a, b) => a + b, 0);
  if (colWidthsPt.length > 0) {
    const widestIdx = colWidthsPt.indexOf(Math.max(...colWidthsPt));
    colWidthsPt[widestIdx] = Math.max(45, colWidthsPt[widestIdx] + widthDiff);
  }

  if (isDataTable) {
    stats.tables++;
    const firstRowAllBold = Array.from(rowBands[0].cells.values()).every((segs) =>
      segs.every((seg) => seg.spans.every((sp) => sp.bold || !sp.str.trim()))
    );

    const rows: TableCellModel[][] = rowBands.map((rb) =>
      columns.map((col, colIdx) => {
        const segs = rb.cells.get(colIdx) ?? [];
        const cellItems: PositionedItem[] = segs.map((seg) => ({
          kind: 'segment',
          x0: seg.x0,
          x1: seg.x1,
          y0: seg.y0,
          y1: seg.y1,
          segment: seg,
        }));
        const cellElements = buildSingleColumnElements(
          cellItems,
          col.x0,
          col.x1,
          bodyFontSize,
          links,
          stats
        );
        return { elements: cellElements };
      })
    );

    return {
      kind: 'table',
      colWidthsPt,
      rows,
      hasHeaderRow: firstRowAllBold,
      variant: 'data-table',
    };
  }

  // Multi-column section or parallel Cards (e.g., 3 Proposed Solution Cards)
  // Check if each column begins with a bold/heading title -> render as clean styled cards!
  const colsStartingWithHeading = columns.filter((col) => {
    const firstSeg = col.items
      .filter((it) => it.kind === 'segment' && it.segment)
      .sort((a, b) => a.y0 - b.y0)[0]?.segment;
    if (!firstSeg) return false;
    const isBold = firstSeg.spans.every((s) => s.bold || !s.str.trim());
    return isBold || firstSeg.fontSize >= bodyFontSize * 1.12;
  }).length;

  const isCardLayout = columns.length >= 2 && columns.length <= 4 && colsStartingWithHeading >= 2;
  if (isCardLayout) {
    stats.tables++;
  }

  const singleRowCells: TableCellModel[] = columns.map((col) => {
    const cellElements = buildSingleColumnElements(
      col.items,
      col.x0,
      col.x1,
      bodyFontSize,
      links,
      stats
    );
    return { elements: cellElements };
  });

  return {
    kind: 'table',
    colWidthsPt,
    rows: [singleRowCells],
    hasHeaderRow: false,
    variant: isCardLayout ? 'cards' : 'columns',
  };
}

function countWordsInElements(elements: LayoutElement[]): number {
  let words = 0;
  for (const el of elements) {
    if (el.kind === 'heading' || el.kind === 'paragraph') {
      const text = el.runs.map((r) => r.text).join('');
      words += text.trim().split(/\s+/).filter(Boolean).length;
    } else if (el.kind === 'table') {
      for (const row of el.rows) {
        for (const cell of row) {
          words += countWordsInElements(cell.elements);
        }
      }
    }
  }
  return words;
}

/**
 * Full 2D layout reconstruction pipeline turning raw PDF page spans, links, and images into
 * a structured AnalyzedDocument ready for Word DOCX generation.
 */
export function analyzeDocumentLayout(rawPages: RawPdfPageData[]): AnalyzedDocument {
  const allFontSizes: number[] = [];
  for (const page of rawPages) {
    for (const span of page.spans) {
      if (span.str.trim().length > 0 && span.fontSize >= 6 && span.fontSize <= 48) {
        allFontSizes.push(span.fontSize);
      }
    }
  }
  const bodyFontSizePt = computeMedian(allFontSizes, 11);

  const pageSegments = rawPages.map((p) => buildTextSegments(p.spans, p.links));
  const { headerKeys, footerKeys } = detectRepeatingHeadersAndFooters(rawPages, pageSegments);

  const analyzedPages: AnalyzedPage[] = [];
  const scannedPages: number[] = [];
  const warnings: string[] = [];

  let totalWords = 0;
  let totalImages = 0;
  let totalTables = 0;
  let totalLinks = 0;

  rawPages.forEach((rawPage, idx) => {
    const segments = pageSegments[idx];
    const topCutoff = rawPage.heightPt * 0.1;
    const bottomCutoff = rawPage.heightPt * 0.9;

    let headerText: string | null = null;
    let footerText: string | null = null;
    const bodySegments: TextSegment[] = [];

    for (const seg of segments) {
      const key = normalizeForHeaderMatch(seg.text);
      if (seg.y1 <= topCutoff && headerKeys.has(key)) {
        headerText = headerText ? `${headerText}   ${seg.text}` : seg.text;
      } else if (seg.y0 >= bottomCutoff && footerKeys.has(key)) {
        footerText = footerText ? `${footerText}   ${seg.text}` : seg.text;
      } else {
        bodySegments.push(seg);
      }
    }

    // Estimate page margins from actual content bounding box, clamped to professional Word bounds
    const allX0 = [
      ...bodySegments.map((s) => s.x0),
      ...rawPage.images.map((im) => im.x),
    ];
    const allX1 = [
      ...bodySegments.map((s) => s.x1),
      ...rawPage.images.map((im) => im.x + im.width),
    ];
    const allY0 = [
      ...bodySegments.map((s) => s.y0),
      ...rawPage.images.map((im) => im.y),
    ];
    const allY1 = [
      ...bodySegments.map((s) => s.y1),
      ...rawPage.images.map((im) => im.y + im.height),
    ];

    const isScannedFallback =
      bodySegments.length === 0 &&
      rawPage.images.some((img) => img.isFullPageFallback);

    const clampMargin = (val: number, fallback: number) =>
      Number.isFinite(val) ? Math.max(28, Math.min(72, Math.round(val))) : fallback;

    const marginsPt = isScannedFallback
      ? { top: 18, bottom: 18, left: 18, right: 18 }
      : {
          left: clampMargin(Math.min(...allX0), 48),
          right: clampMargin(rawPage.widthPt - Math.max(...allX1), 48),
          top: clampMargin(Math.min(...allY0), 44),
          bottom: clampMargin(rawPage.heightPt - Math.max(...allY1), 44),
        };

    const contentLeft = marginsPt.left;
    const contentRight = Math.max(contentLeft + 120, rawPage.widthPt - marginsPt.right);
    const contentWidth = contentRight - contentLeft;

    const positionedItems: PositionedItem[] = [
      ...bodySegments.map<PositionedItem>((seg) => ({
        kind: 'segment',
        x0: seg.x0,
        x1: seg.x1,
        y0: seg.y0,
        y1: seg.y1,
        segment: seg,
      })),
      ...rawPage.images.map<PositionedItem>((img) => ({
        kind: 'image',
        x0: img.x,
        x1: img.x + img.width,
        y0: img.y,
        y1: img.y + img.height,
        image: img,
      })),
    ];

    const pageStats = { links: 0, images: 0, tables: 0 };
    const elements: LayoutElement[] = [];

    if (isScannedFallback) {
      scannedPages.push(rawPage.pageNumber);
      for (const img of rawPage.images) {
        const scale = Math.min(
          contentWidth / Math.max(1, img.width),
          (rawPage.heightPt - marginsPt.top - marginsPt.bottom) / Math.max(1, img.height),
          1
        );
        elements.push({
          kind: 'image',
          bytes: img.bytes,
          type: img.type,
          widthPt: Math.max(40, Math.round(img.width * scale)),
          heightPt: Math.max(40, Math.round(img.height * scale)),
          alignment: 'center',
          altText: `Scanned page ${rawPage.pageNumber}`,
        });
        pageStats.images++;
      }
    } else {
      const bands = segmentIntoVerticalBands(
        positionedItems,
        contentLeft,
        contentRight,
        bodyFontSizePt
      );

      for (const band of bands) {
        const columns = partitionIntoColumns(band.items, contentLeft, contentRight);
        if (columns && columns.length >= 2) {
          const tableBlock = buildMultiColumnOrTableBlock(
            columns,
            contentWidth,
            bodyFontSizePt,
            rawPage.links,
            pageStats
          );
          elements.push(tableBlock);
        } else {
          const singleColEls = buildSingleColumnElements(
            band.items,
            contentLeft,
            contentRight,
            bodyFontSizePt,
            rawPage.links,
            pageStats
          );
          elements.push(...singleColEls);
        }
      }
    }

    const pageWordCount = countWordsInElements(elements);
    totalWords += pageWordCount;
    totalImages += pageStats.images;
    totalTables += pageStats.tables;
    totalLinks += pageStats.links;

    analyzedPages.push({
      pageNumber: rawPage.pageNumber,
      widthPt: rawPage.widthPt,
      heightPt: rawPage.heightPt,
      marginsPt,
      headerText,
      footerText,
      elements,
      wordCount: pageWordCount,
      imageCount: pageStats.images,
      tableCount: pageStats.tables,
      linkCount: pageStats.links,
      isScannedFallback,
    });
  });

  if (scannedPages.length > 0) {
    warnings.push(
      scannedPages.length === rawPages.length
        ? 'No selectable text layer was detected (scanned or image-only PDF). Pages were preserved as embedded images. Use Original Layout mode for exact full-bleed appearance or run OCR to edit scanned text.'
        : `Page${scannedPages.length === 1 ? '' : 's'} ${scannedPages.join(', ')} had no selectable text layer and ${scannedPages.length === 1 ? 'was' : 'were'} preserved as embedded image${scannedPages.length === 1 ? '' : 's'}.`
    );
  }

  return {
    pages: analyzedPages,
    bodyFontSizePt,
    totalWords,
    totalImages,
    totalTables,
    totalLinks,
    scannedPages,
    warnings,
  };
}
