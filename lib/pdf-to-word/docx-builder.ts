import type {
  AnalyzedDocument,
  AnalyzedPage,
  LayoutElement,
  RenderedPdfPageImage,
  StyledTextRun,
  TableBlock,
  TextAlignment,
} from './types';
import { PdfToWordError } from './types';

export const DOCX_MIME_TYPE =
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

function ptToTwip(pt: number): number {
  return Math.max(0, Math.round(pt * 20));
}

function ptToPx96(pt: number): number {
  return Math.max(1, Math.round((pt * 96) / 72));
}

function isValidZipBytes(bytes: Uint8Array): boolean {
  return (
    bytes.byteLength >= 100 &&
    bytes[0] === 0x50 &&
    bytes[1] === 0x4b &&
    bytes[2] === 0x03 &&
    bytes[3] === 0x04
  );
}

/**
 * Computes OOXML-accurate page size input for `docx`, accounting for `docx`'s automatic
 * width/height swap when `orientation === PageOrientation.LANDSCAPE`.
 */
export function buildDocxPageSize(
  widthPt: number,
  heightPt: number,
  PageOrientation: { readonly PORTRAIT: 'portrait'; readonly LANDSCAPE: 'landscape' }
) {
  const safeW = Math.max(144, widthPt);
  const safeH = Math.max(144, heightPt);
  const isLandscape = safeW > safeH;

  if (isLandscape) {
    return {
      width: ptToTwip(safeH),
      height: ptToTwip(safeW),
      orientation: PageOrientation.LANDSCAPE,
    };
  }
  return {
    width: ptToTwip(safeW),
    height: ptToTwip(safeH),
    orientation: PageOrientation.PORTRAIT,
  };
}

/**
 * Mode A: Build a structured, editable Microsoft Word (.docx) file from an AnalyzedDocument.
 * Preserves headings, paragraphs, font sizes/weights/italics, alignment, real Word tables,
 * multi-column/card layouts, clickable hyperlinks, extracted images, page dimensions,
 * margins, repeating headers/footers, and page breaks.
 */
export async function buildEditableDocxBytes(
  analyzed: AnalyzedDocument,
  options: { preservePageBreaks?: boolean } = {}
): Promise<Uint8Array> {
  const { preservePageBreaks = true } = options;
  const docx = await import('docx');
  const {
    AlignmentType,
    BorderStyle,
    Document,
    ExternalHyperlink,
    Footer,
    Header,
    HeadingLevel,
    ImageRun,
    Packer,
    PageBreak,
    PageOrientation,
    Paragraph,
    ShadingType,
    Table,
    TableCell,
    TableLayoutType,
    TableRow,
    TextRun,
    VerticalAlign,
    WidthType,
  } = docx;

  type DocxChild = InstanceType<typeof Paragraph> | InstanceType<typeof Table>;

  const mapAlign = (align: TextAlignment) => {
    if (align === 'center') return AlignmentType.CENTER;
    if (align === 'right') return AlignmentType.RIGHT;
    return AlignmentType.LEFT;
  };

  const buildRuns = (runs: StyledTextRun[]) => {
    return runs.map((run) => {
      const textRun = new TextRun({
        text: run.text,
        bold: run.bold || undefined,
        italics: run.italic || undefined,
        size: Math.max(14, Math.min(144, Math.round(run.fontSizePt * 2))),
        font: run.fontFamily || 'Calibri',
        color: run.linkUrl ? '1D4ED8' : run.colorHex?.replace(/^#/, ''),
        underline: run.linkUrl ? {} : undefined,
      });

      if (run.linkUrl) {
        return new ExternalHyperlink({
          link: run.linkUrl,
          children: [textRun],
        });
      }
      return textRun;
    });
  };

  const buildElement = (el: LayoutElement): DocxChild => {
    if (el.kind === 'heading') {
      const level =
        el.level === 1
          ? HeadingLevel.HEADING_1
          : el.level === 2
          ? HeadingLevel.HEADING_2
          : HeadingLevel.HEADING_3;
      return new Paragraph({
        heading: level,
        alignment: mapAlign(el.alignment),
        spacing: {
          before: ptToTwip(el.spaceBeforePt),
          after: ptToTwip(el.spaceAfterPt),
        },
        children: buildRuns(el.runs),
      });
    }

    if (el.kind === 'paragraph') {
      return new Paragraph({
        alignment: mapAlign(el.alignment),
        indent:
          el.indentLeftPt > 0
            ? { left: ptToTwip(el.indentLeftPt) }
            : el.isBullet
            ? { left: ptToTwip(18), hanging: ptToTwip(10) }
            : undefined,
        spacing: {
          before: ptToTwip(el.spaceBeforePt),
          after: ptToTwip(el.spaceAfterPt),
          line: 264, // Clean 1.1x line spacing for comfortable editing in Word
        },
        children: buildRuns(el.runs),
      });
    }

    if (el.kind === 'image') {
      return new Paragraph({
        alignment: mapAlign(el.alignment),
        spacing: { before: ptToTwip(4), after: ptToTwip(8) },
        children: [
          new ImageRun({
            type: el.type,
            data: el.bytes,
            transformation: {
              width: ptToPx96(el.widthPt),
              height: ptToPx96(el.heightPt),
            },
            altText: {
              name: el.altText,
              title: el.altText,
              description: el.altText,
            },
          }),
        ],
      });
    }

    // Table / Multi-column / Cards
    return buildTable(el);
  };

  const buildTable = (tbl: TableBlock): InstanceType<typeof Table> => {
    const colWidthsTwips = tbl.colWidthsPt.map((w) => ptToTwip(w));
    const totalWidthTwips = colWidthsTwips.reduce((a, b) => a + b, 0);

    const borderStyle =
      tbl.variant === 'data-table'
        ? { style: BorderStyle.SINGLE, size: 4, color: 'CBD5E1' }
        : tbl.variant === 'cards'
        ? { style: BorderStyle.SINGLE, size: 4, color: 'E2E8F0' }
        : { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' };

    const cellPad =
      tbl.variant === 'cards'
        ? { top: 140, bottom: 140, left: 160, right: 160 }
        : tbl.variant === 'data-table'
        ? { top: 90, bottom: 90, left: 120, right: 120 }
        : { top: 40, bottom: 40, left: 80, right: 120 };

    const rows = tbl.rows.map((row, rowIdx) => {
      const isHeader = tbl.hasHeaderRow && rowIdx === 0;
      return new TableRow({
        tableHeader: isHeader,
        cantSplit: true,
        children: row.map((cell, colIdx) => {
          const cellChildren: DocxChild[] =
            cell.elements.length > 0
              ? cell.elements.map((child) => buildElement(child))
              : [new Paragraph({ text: '' })];

          const shading = isHeader
            ? { type: ShadingType.CLEAR, color: 'auto', fill: 'F1F5F9' }
            : tbl.variant === 'cards'
            ? { type: ShadingType.CLEAR, color: 'auto', fill: 'FAFAFB' }
            : undefined;

          return new TableCell({
            width: { size: colWidthsTwips[colIdx] ?? ptToTwip(120), type: WidthType.DXA },
            margins: cellPad,
            verticalAlign: VerticalAlign.TOP,
            shading,
            borders: {
              top: borderStyle,
              bottom: borderStyle,
              left: borderStyle,
              right: borderStyle,
            },
            children: cellChildren,
          });
        }),
      });
    });

    return new Table({
      width: { size: totalWidthTwips, type: WidthType.DXA },
      columnWidths: colWidthsTwips,
      layout: TableLayoutType.FIXED,
      borders: {
        top: borderStyle,
        bottom: borderStyle,
        left: borderStyle,
        right: borderStyle,
        insideHorizontal: borderStyle,
        insideVertical: borderStyle,
      },
      rows,
    });
  };

  const makeHeaderFooter = (page: AnalyzedPage) => {
    const headers = page.headerText
      ? {
          default: new Header({
            children: [
              new Paragraph({
                alignment: AlignmentType.RIGHT,
                children: [
                  new TextRun({
                    text: page.headerText,
                    size: 18,
                    color: '64748B',
                    font: 'Calibri',
                  }),
                ],
              }),
            ],
          }),
        }
      : undefined;

    const footers = page.footerText
      ? {
          default: new Footer({
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new TextRun({
                    text: page.footerText,
                    size: 18,
                    color: '64748B',
                    font: 'Calibri',
                  }),
                ],
              }),
            ],
          }),
        }
      : undefined;

    return { headers, footers };
  };

  const sections = [];

  if (preservePageBreaks) {
    // One Word section per PDF page preserves exact page breaks, mixed orientations, and per-page margins
    for (const page of analyzed.pages) {
      const children: DocxChild[] =
        page.elements.length > 0
          ? page.elements.map((el) => buildElement(el))
          : [new Paragraph({ text: '' })];

      const { headers, footers } = makeHeaderFooter(page);
      sections.push({
        properties: {
          page: {
            size: buildDocxPageSize(page.widthPt, page.heightPt, PageOrientation),
            margin: {
              top: ptToTwip(page.marginsPt.top),
              bottom: ptToTwip(page.marginsPt.bottom),
              left: ptToTwip(page.marginsPt.left),
              right: ptToTwip(page.marginsPt.right),
              header: ptToTwip(20),
              footer: ptToTwip(20),
            },
          },
        },
        headers,
        footers,
        children,
      });
    }
  } else {
    // Continuous flow across pages using the primary page geometry
    const firstPage = analyzed.pages[0];
    const children: DocxChild[] = [];
    analyzed.pages.forEach((page, idx) => {
      if (idx > 0 && page.elements.length > 0 && children.length > 0) {
        children.push(new Paragraph({ spacing: { after: 120 }, children: [new TextRun('')] }));
      }
      for (const el of page.elements) {
        children.push(buildElement(el));
      }
    });
    if (children.length === 0) {
      children.push(new Paragraph({ children: [new PageBreak()] }));
    }
    const { headers, footers } = firstPage
      ? makeHeaderFooter(firstPage)
      : { headers: undefined, footers: undefined };

    sections.push({
      properties: firstPage
        ? {
            page: {
              size: buildDocxPageSize(firstPage.widthPt, firstPage.heightPt, PageOrientation),
              margin: {
                top: ptToTwip(firstPage.marginsPt.top),
                bottom: ptToTwip(firstPage.marginsPt.bottom),
                left: ptToTwip(firstPage.marginsPt.left),
                right: ptToTwip(firstPage.marginsPt.right),
                header: ptToTwip(20),
                footer: ptToTwip(20),
              },
            },
          }
        : {},
      headers,
      footers,
      children,
    });
  }

  const doc = new Document({
    creator: 'PDFNova',
    description: 'Converted from PDF using PDFNova Editable Word mode',
    sections,
  });

  const arrayBuffer = await Packer.toArrayBuffer(doc);
  const bytes = new Uint8Array(arrayBuffer);
  if (!isValidZipBytes(bytes)) {
    throw new PdfToWordError(
      'CONVERSION_FAILED',
      'Generated Word document failed integrity validation.'
    );
  }
  return bytes;
}

/**
 * Mode B: Build an Original-Layout Microsoft Word (.docx) file from high-resolution rendered PDF pages.
 * Each PDF page becomes an exact matching Word section with zero margins and a non-distorted
 * full-page image preserving illustrations, logos, colours, tables, and positioning 1:1.
 */
export async function buildOriginalLayoutDocxBytes(
  renderedPages: RenderedPdfPageImage[]
): Promise<Uint8Array> {
  if (renderedPages.length === 0) {
    throw new PdfToWordError('CONVERSION_FAILED', 'No pages were rendered from the PDF.');
  }

  const { AlignmentType, Document, ImageRun, Packer, PageOrientation, Paragraph } = await import(
    'docx'
  );

  const sections = renderedPages.map((page) => {
    // Keep exact aspect ratio and subtract 1px safety epsilon so Microsoft Word & LibreOffice
    // never push a trailing empty line onto a blank spillover page.
    const targetWidthPx = Math.max(10, ptToPx96(page.widthPt) - 1);
    const aspectRatio =
      page.pixelWidth > 0 && page.pixelHeight > 0
        ? page.pixelHeight / page.pixelWidth
        : page.heightPt / Math.max(1, page.widthPt);
    const targetHeightPx = Math.max(
      10,
      Math.min(ptToPx96(page.heightPt) - 1, Math.round(targetWidthPx * aspectRatio))
    );

    return {
      properties: {
        page: {
          size: buildDocxPageSize(page.widthPt, page.heightPt, PageOrientation),
          margin: {
            top: 0,
            bottom: 0,
            left: 0,
            right: 0,
            header: 0,
            footer: 0,
          },
        },
      },
      children: [
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { before: 0, after: 0, line: 240 },
          children: [
            new ImageRun({
              type: page.type,
              data: page.bytes,
              transformation: {
                width: targetWidthPx,
                height: targetHeightPx,
              },
              altText: {
                name: `Page ${page.pageNumber}`,
                title: `Page ${page.pageNumber}`,
                description: `Original-layout rendered PDF page ${page.pageNumber}`,
              },
            }),
          ],
        }),
      ],
    };
  });

  const doc = new Document({
    creator: 'PDFNova',
    description: 'Converted from PDF using PDFNova Original Layout mode',
    sections,
  });

  const arrayBuffer = await Packer.toArrayBuffer(doc);
  const bytes = new Uint8Array(arrayBuffer);
  if (!isValidZipBytes(bytes)) {
    throw new PdfToWordError(
      'CONVERSION_FAILED',
      'Generated Original Layout Word document failed integrity validation.'
    );
  }
  return bytes;
}
