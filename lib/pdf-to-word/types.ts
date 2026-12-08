export type PdfToWordMode = 'editable' | 'original-layout';

export type PdfToWordErrorCode =
  | 'EMPTY_FILE'
  | 'INVALID_TYPE'
  | 'CORRUPTED_PDF'
  | 'PASSWORD_REQUIRED'
  | 'PASSWORD_INCORRECT'
  | 'CANCELLED'
  | 'CONVERSION_FAILED';

export class PdfToWordError extends Error {
  readonly code: PdfToWordErrorCode;

  constructor(code: PdfToWordErrorCode, message: string) {
    super(message);
    this.name = 'PdfToWordError';
    this.code = code;
  }
}

export interface RawTextSpan {
  str: string;
  /** Left X in top-down PDF points (0 = left edge) */
  x: number;
  /** Top Y in top-down PDF points (0 = top edge) */
  y: number;
  width: number;
  height: number;
  fontSize: number;
  fontName: string;
  fontFamily: string;
  bold: boolean;
  italic: boolean;
  colorHex?: string;
  hasEOL?: boolean;
}

export interface RawLinkAnnotation {
  x: number;
  y: number;
  width: number;
  height: number;
  url: string;
}

export interface RawExtractedImage {
  id: string;
  /** Left X in top-down PDF points */
  x: number;
  /** Top Y in top-down PDF points */
  y: number;
  /** Rendered width on page in PDF points */
  width: number;
  /** Rendered height on page in PDF points */
  height: number;
  pixelWidth: number;
  pixelHeight: number;
  bytes: Uint8Array;
  type: 'png' | 'jpg';
  isFullPageFallback?: boolean;
}

export interface RawPdfPageData {
  pageNumber: number;
  widthPt: number;
  heightPt: number;
  spans: RawTextSpan[];
  links: RawLinkAnnotation[];
  images: RawExtractedImage[];
}

export interface RenderedPdfPageImage {
  pageNumber: number;
  widthPt: number;
  heightPt: number;
  pixelWidth: number;
  pixelHeight: number;
  bytes: Uint8Array;
  type: 'png' | 'jpg';
}

export type TextAlignment = 'left' | 'center' | 'right';

export interface StyledTextRun {
  text: string;
  fontSizePt: number;
  fontFamily: string;
  bold: boolean;
  italic: boolean;
  colorHex?: string;
  linkUrl?: string;
}

export interface HeadingBlock {
  kind: 'heading';
  level: 1 | 2 | 3;
  runs: StyledTextRun[];
  alignment: TextAlignment;
  spaceBeforePt: number;
  spaceAfterPt: number;
}

export interface ParagraphBlock {
  kind: 'paragraph';
  runs: StyledTextRun[];
  alignment: TextAlignment;
  indentLeftPt: number;
  isBullet: boolean;
  spaceBeforePt: number;
  spaceAfterPt: number;
}

export interface TableCellModel {
  elements: LayoutElement[];
  colSpan?: number;
}

export interface TableBlock {
  kind: 'table';
  colWidthsPt: number[];
  rows: TableCellModel[][];
  hasHeaderRow: boolean;
  variant: 'data-table' | 'cards' | 'columns';
}

export interface ImageBlock {
  kind: 'image';
  bytes: Uint8Array;
  type: 'png' | 'jpg';
  widthPt: number;
  heightPt: number;
  alignment: TextAlignment;
  altText: string;
}

export type LayoutElement = HeadingBlock | ParagraphBlock | TableBlock | ImageBlock;

export interface AnalyzedPage {
  pageNumber: number;
  widthPt: number;
  heightPt: number;
  marginsPt: {
    top: number;
    bottom: number;
    left: number;
    right: number;
  };
  headerText: string | null;
  footerText: string | null;
  elements: LayoutElement[];
  wordCount: number;
  imageCount: number;
  tableCount: number;
  linkCount: number;
  isScannedFallback: boolean;
}

export interface AnalyzedDocument {
  pages: AnalyzedPage[];
  bodyFontSizePt: number;
  totalWords: number;
  totalImages: number;
  totalTables: number;
  totalLinks: number;
  scannedPages: number[];
  warnings: string[];
}

export interface PdfToWordOptions {
  mode: PdfToWordMode;
  preservePageBreaks?: boolean;
  /** Target DPI for Original Layout rendering (default 200) */
  renderDpi?: number;
  /** Image format for Original Layout mode (default 'jpg') */
  imageFormat?: 'jpg' | 'png';
  password?: string;
  signal?: AbortSignal;
  onProgress?: (pct: number, stage: string) => void;
}

export interface PdfToWordResult {
  blob: Blob;
  bytes: Uint8Array;
  mode: PdfToWordMode;
  pageCount: number;
  wordCount: number;
  imageCount: number;
  tableCount: number;
  linkCount: number;
  scannedPages: number[];
  warnings: string[];
}
