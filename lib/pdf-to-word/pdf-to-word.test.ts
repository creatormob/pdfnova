import test from 'node:test';
import assert from 'node:assert/strict';
import JSZip from 'jszip';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { analyzeDocumentLayout, inferFontStyle } from './layout-analyzer';
import {
  buildEditableDocxBytes,
  buildOriginalLayoutDocxBytes,
} from './docx-builder';
import { protectPdfBytes } from '../pdf-core-ops';
import { hasPdfMagicHeader } from '../pdf-helpers';
import type {
  RawExtractedImage,
  RawPdfPageData,
  RawTextSpan,
  RenderedPdfPageImage,
} from './types';

// Deterministic valid 1x1 RGB PNG generator (unique per RGB color so docx does not deduplicate distinct figures)
function createSolidPng(r: number, g: number, b: number): Uint8Array {
  // Build minimal valid 2x2 PNG by mutating a known valid PNG's tEXt chunk or using precomputed valid RGB PNGs
  // Precomputed valid 1x1 PNGs with distinct colors:
  const palette = [
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGP4z8AAAAMBAQDJ/pLvAAAAAElFTkSuQmCC', // red
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGNgYPgPAAEDAQAIicLsAAAAAElFTkSuQmCC', // green
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGNgYGAAAAAEAAH2FzhVAAAAAElFTkSuQmCC', // black
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGP4//8/AAX+Av4N70a4AAAAAElFTkSuQmCC', // white
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGNgYPj/HwADAgH/l5c59wAAAABJRU5ErkJggg==', // cyan
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGP4z8DwHwAFAAH/iZk9HQAAAABJRU5ErkJggg==', // yellow
    'iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAEklEQVR42mP8z8BQzwAEjDAGACcBA/+7X6i9AAAAAElFTkSuQmCC', // 2x2 magenta
  ];
  const idx = Math.abs(r * 7 + g * 3 + b) % palette.length;
  return Uint8Array.from(Buffer.from(palette[idx], 'base64'));
}

const SAMPLE_PNG_BYTES = createSolidPng(0, 0, 0);

function span(
  str: string,
  x: number,
  y: number,
  opts: Partial<RawTextSpan> = {}
): RawTextSpan {
  const fontSize = opts.fontSize ?? 11;
  return {
    str,
    x,
    y,
    width: opts.width ?? Math.max(8, str.length * fontSize * 0.52),
    height: opts.height ?? fontSize,
    fontSize,
    fontName: opts.fontName ?? (opts.bold ? 'Helvetica-Bold' : 'Helvetica'),
    fontFamily: opts.fontFamily ?? 'Arial',
    bold: opts.bold ?? false,
    italic: opts.italic ?? false,
    colorHex: opts.colorHex,
  };
}

let imageSeedCounter = 0;

function makeSampleImage(
  id: string,
  x: number,
  y: number,
  width: number,
  height: number,
  isFullPageFallback = false
): RawExtractedImage {
  const seed = imageSeedCounter++;
  return {
    id,
    x,
    y,
    width,
    height,
    pixelWidth: Math.round(width * 2),
    pixelHeight: Math.round(height * 2),
    bytes: createSolidPng(seed, seed + 1, seed + 2),
    type: 'png',
    isFullPageFallback,
  };
}

async function inspectDocxZip(bytes: Uint8Array) {
  assert.equal(bytes[0], 0x50, 'DOCX must start with ZIP signature P');
  assert.equal(bytes[1], 0x4b, 'DOCX must start with ZIP signature K');
  const zip = await JSZip.loadAsync(bytes);
  const contentTypes = await zip.file('[Content_Types].xml')?.async('string');
  const documentXml = await zip.file('word/document.xml')?.async('string');
  const relsXml = await zip.file('word/_rels/document.xml.rels')?.async('string');
  assert.ok(contentTypes, 'DOCX must contain [Content_Types].xml');
  assert.ok(documentXml, 'DOCX must contain word/document.xml');
  assert.ok(relsXml, 'DOCX must contain word/_rels/document.xml.rels');

  const mediaFiles = Object.keys(zip.files).filter((k) => k.startsWith('word/media/'));
  const headerFiles = Object.keys(zip.files).filter((k) => /^word\/header\d+\.xml$/.test(k));
  const footerFiles = Object.keys(zip.files).filter((k) => /^word\/footer\d+\.xml$/.test(k));

  const headerXmls = await Promise.all(headerFiles.map((f) => zip.file(f)!.async('string')));
  const footerXmls = await Promise.all(footerFiles.map((f) => zip.file(f)!.async('string')));

  return {
    zip,
    contentTypes,
    documentXml,
    relsXml,
    mediaFiles,
    headerXmls,
    footerXmls,
  };
}

test('inferFontStyle detects bold, italic, and cleans font families accurately', () => {
  assert.deepEqual(inferFontStyle('ABCDEE+Helvetica-Bold', 'sans-serif'), {
    bold: true,
    italic: false,
    cleanFamily: 'Calibri',
  });
  assert.deepEqual(inferFontStyle('Times-BoldItalic', 'Times-BoldItalic'), {
    bold: true,
    italic: true,
    cleanFamily: 'Times New Roman',
  });
  assert.deepEqual(inferFontStyle('g_d0_f1', 'sans-serif'), {
    bold: false,
    italic: false,
    cleanFamily: 'Calibri',
  });
});

test('1. Simple text PDF reconstructs heading hierarchy, reflowed paragraphs, and bold/italic formatting', async () => {
  const page: RawPdfPageData = {
    pageNumber: 1,
    widthPt: 595,
    heightPt: 842,
    links: [],
    images: [],
    spans: [
      span('Quarterly Engineering Summary', 54, 64, { fontSize: 22, bold: true }),
      span('Introduction', 54, 112, { fontSize: 15, bold: true }),
      span('Browser-based document processing keeps', 54, 140, { fontSize: 11, width: 215 }),
      span('sensitive user data', 274, 140, { fontSize: 11, bold: true, width: 105 }),
      span('private on device.', 384, 140, { fontSize: 11, italic: true, width: 95 }),
      span('This second line wraps directly into the same paragraph without hard breaks.', 54, 156, {
        fontSize: 11,
        width: 420,
      }),
    ],
  };

  const analyzed = analyzeDocumentLayout([page]);
  assert.equal(analyzed.pages.length, 1);
  assert.equal(analyzed.pages[0].elements[0].kind, 'heading');
  assert.equal(analyzed.pages[0].elements[1].kind, 'heading');
  assert.equal(analyzed.pages[0].elements[2].kind, 'paragraph');

  const docxBytes = await buildEditableDocxBytes(analyzed);
  const { documentXml } = await inspectDocxZip(docxBytes);
  assert.ok(documentXml.includes('Quarterly Engineering Summary'));
  assert.ok(documentXml.includes('Heading1'));
  assert.ok(documentXml.includes('<w:b/>'));
  assert.ok(documentXml.includes('<w:i/>'));
  assert.ok(documentXml.includes('sensitive user data'));
  // A4 portrait page dimensions: 595*20 = 11900, 842*20 = 16840
  assert.ok(documentXml.includes('w:w="11900"'));
  assert.ok(documentXml.includes('w:h="16840"'));
});

test('2. Multi-column PDF keeps left and right columns strictly separated without cross-merging text', async () => {
  const page: RawPdfPageData = {
    pageNumber: 1,
    widthPt: 612,
    heightPt: 792,
    links: [],
    images: [],
    spans: [
      span('Two-Column Architecture Overview', 50, 52, { fontSize: 20, bold: true, width: 460 }),
      // Left column (x: 50..270)
      span('Left Column Title', 50, 110, { fontSize: 13, bold: true, width: 160 }),
      span('Left paragraph line one explains', 50, 130, { fontSize: 11, width: 210 }),
      span('local sensor ingestion pipelines.', 50, 145, { fontSize: 11, width: 210 }),
      // Right column (x: 330..550)
      span('Right Column Title', 330, 110, { fontSize: 13, bold: true, width: 170 }),
      span('Right paragraph line one covers', 330, 130, { fontSize: 11, width: 210 }),
      span('encrypted satellite telemetry sync.', 330, 145, { fontSize: 11, width: 210 }),
    ],
  };

  const analyzed = analyzeDocumentLayout([page]);
  const tableEl = analyzed.pages[0].elements.find((e) => e.kind === 'table');
  assert.ok(tableEl && tableEl.kind === 'table', 'Multi-column section must be reconstructed as a column table');
  assert.equal(tableEl.colWidthsPt.length, 2, 'Expected exactly 2 distinct columns');

  const docxBytes = await buildEditableDocxBytes(analyzed);
  const { documentXml } = await inspectDocxZip(docxBytes);
  assert.ok(documentXml.includes('<w:tbl>'), 'Expected Word table XML for multi-column separation');
  // Verify left and right text are NOT concatenated into a single merged run
  assert.ok(!documentXml.includes('Left paragraph line one explains Right paragraph line one covers'));
  assert.ok(documentXml.includes('local sensor ingestion pipelines.'));
  assert.ok(documentXml.includes('encrypted satellite telemetry sync.'));
});

test('3. PDF containing tables reconstructs real structured Word data tables with header row', async () => {
  const page: RawPdfPageData = {
    pageNumber: 1,
    widthPt: 612,
    heightPt: 792,
    links: [],
    images: [],
    spans: [
      span('Feasibility Metrics', 50, 60, { fontSize: 18, bold: true, width: 240 }),
      // Header row
      span('Dimension', 50, 110, { fontSize: 11, bold: true, width: 110 }),
      span('Target Benchmark', 230, 110, { fontSize: 11, bold: true, width: 140 }),
      span('Status', 440, 110, { fontSize: 11, bold: true, width: 80 }),
      // Row 1
      span('Latency', 50, 135, { fontSize: 11, width: 90 }),
      span('Under 200 ms', 230, 135, { fontSize: 11, width: 120 }),
      span('Verified', 440, 135, { fontSize: 11, width: 70 }),
      // Row 2
      span('Battery Life', 50, 160, { fontSize: 11, width: 100 }),
      span('18 months field', 230, 160, { fontSize: 11, width: 125 }),
      span('Tested', 440, 160, { fontSize: 11, width: 70 }),
      // Row 3
      span('Unit Cost', 50, 185, { fontSize: 11, width: 90 }),
      span('Under $45 / node', 230, 185, { fontSize: 11, width: 130 }),
      span('Approved', 440, 185, { fontSize: 11, width: 80 }),
    ],
  };

  const analyzed = analyzeDocumentLayout([page]);
  const dataTable = analyzed.pages[0].elements.find((e) => e.kind === 'table');
  assert.ok(dataTable && dataTable.kind === 'table');
  assert.equal(dataTable.variant, 'data-table');
  assert.equal(dataTable.rows.length, 4);
  assert.equal(dataTable.hasHeaderRow, true);

  const docxBytes = await buildEditableDocxBytes(analyzed);
  const { documentXml } = await inspectDocxZip(docxBytes);
  assert.ok(documentXml.includes('<w:tblHeader/>'), 'Data table must mark first row as header');
  assert.ok(documentXml.includes('Under 200 ms'));
  assert.ok(documentXml.includes('Under $45 / node'));
});

test('4. PDF containing images embeds extracted media files into DOCX cleanly', async () => {
  const page: RawPdfPageData = {
    pageNumber: 1,
    widthPt: 612,
    heightPt: 792,
    links: [],
    images: [makeSampleImage('p1-logo', 246, 120, 120, 90)],
    spans: [
      span('Visual System Report', 180, 60, { fontSize: 20, bold: true, width: 250 }),
      span('Figure 1: System architecture illustration embedded below.', 50, 240, {
        fontSize: 11,
        width: 340,
      }),
    ],
  };

  const analyzed = analyzeDocumentLayout([page]);
  assert.equal(analyzed.totalImages, 1);

  const docxBytes = await buildEditableDocxBytes(analyzed);
  const { documentXml, mediaFiles } = await inspectDocxZip(docxBytes);
  assert.equal(mediaFiles.length, 1, 'Expected 1 embedded image in word/media/');
  assert.ok(documentXml.includes('<w:drawing>'), 'Expected Word drawing XML for embedded image');
});

test('5. Scanned image-only PDF handles fallback cleanly in Editable mode and 1:1 in Original Layout mode', async () => {
  const scannedPage: RawPdfPageData = {
    pageNumber: 1,
    widthPt: 595,
    heightPt: 842,
    links: [],
    spans: [],
    images: [makeSampleImage('p1-scanned', 0, 0, 595, 842, true)],
  };

  const analyzed = analyzeDocumentLayout([scannedPage]);
  assert.deepEqual(analyzed.scannedPages, [1]);
  assert.ok(analyzed.warnings.length > 0, 'Must emit clear user warning for scanned pages');
  assert.equal(analyzed.totalImages, 1);

  const editableBytes = await buildEditableDocxBytes(analyzed);
  const editableZip = await inspectDocxZip(editableBytes);
  assert.equal(editableZip.mediaFiles.length, 1);

  const rendered: RenderedPdfPageImage[] = [
    {
      pageNumber: 1,
      widthPt: 595,
      heightPt: 842,
      pixelWidth: 1653,
      pixelHeight: 2339,
      bytes: SAMPLE_PNG_BYTES,
      type: 'png',
    },
  ];
  const origBytes = await buildOriginalLayoutDocxBytes(rendered);
  const origZip = await inspectDocxZip(origBytes);
  assert.equal(origZip.mediaFiles.length, 1);
  assert.ok(origZip.documentXml.includes('w:top="0"'));
  assert.ok(origZip.documentXml.includes('w:left="0"'));
});

test('6. Password-protected PDF encryption and validation work cleanly with PDF.js / pdf-lib', async () => {
  const pdfDoc = await PDFDocument.create();
  const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const p = pdfDoc.addPage([612, 792]);
  p.drawText('Confidential SIH Architecture Specification', {
    x: 54,
    y: 720,
    size: 16,
    font,
    color: rgb(0.1, 0.1, 0.1),
  });
  const plainBytes = await pdfDoc.save();
  const encryptedBytes = await protectPdfBytes(plainBytes, {
    userPassword: 'terra-secret-2026',
    allowPrint: true,
    allowCopy: true,
  });

  assert.equal(hasPdfMagicHeader(encryptedBytes), true);
  // Plain unauthenticated load must reject
  await assert.rejects(() => PDFDocument.load(encryptedBytes, { ignoreEncryption: false }));
});

test('7. Terra Sentinel 6-page Smart India Hackathon 2026 benchmark: Editable Word AND Original Layout DOCX', async () => {
  // Authentic 16:9 widescreen pitch deck geometry (960pt x 540pt)
  const W = 960;
  const H = 540;

  const terraSentinelPages: RawPdfPageData[] = [
    // Page 1: Title page, SIH logo, and brain illustration
    {
      pageNumber: 1,
      widthPt: W,
      heightPt: H,
      links: [],
      images: [
        makeSampleImage('sih-logo', 420, 48, 120, 72),
        makeSampleImage('brain-illustration', 360, 290, 240, 170),
      ],
      spans: [
        span('SIH 2026 · Terra Sentinel', 740, 20, { fontSize: 10, width: 160 }),
        span('TERRA SENTINEL', 290, 155, { fontSize: 34, bold: true, width: 380 }),
        span('Autonomous Geospatial Intelligence & Disaster Early Warning', 200, 205, {
          fontSize: 16,
          italic: true,
          width: 560,
        }),
        span('Smart India Hackathon 2026 · Team Terra Sentinel · Page 1', 300, 508, {
          fontSize: 10,
          width: 360,
        }),
      ],
    },
    // Page 2: Three proposed-solution cards side-by-side
    {
      pageNumber: 2,
      widthPt: W,
      heightPt: H,
      links: [],
      images: [],
      spans: [
        span('SIH 2026 · Terra Sentinel', 740, 20, { fontSize: 10, width: 160 }),
        span('Proposed Solution Architecture', 60, 62, { fontSize: 22, bold: true, width: 420 }),
        // Card 1 (x: 60..300)
        span('1. Edge Sensor Mesh', 60, 130, { fontSize: 14, bold: true, width: 220 }),
        span('Solar-powered LoRaWAN nodes capture', 60, 156, { fontSize: 11, width: 225 }),
        span('soil moisture, tilt, and seismic tremor.', 60, 174, { fontSize: 11, width: 225 }),
        // Card 2 (x: 360..600)
        span('2. Predictive Neural Engine', 360, 130, { fontSize: 14, bold: true, width: 220 }),
        span('Spatiotemporal graph transformers', 360, 156, { fontSize: 11, width: 225 }),
        span('forecast landslide risk 48h ahead.', 360, 174, { fontSize: 11, width: 225 }),
        // Card 3 (x: 660..900)
        span('3. Rapid Civic Alerts', 660, 130, { fontSize: 14, bold: true, width: 220 }),
        span('Multilingual SMS and siren broadcasts', 660, 156, { fontSize: 11, width: 225 }),
        span('reach district control rooms in 3s.', 660, 174, { fontSize: 11, width: 225 }),
        span('Smart India Hackathon 2026 · Team Terra Sentinel · Page 2', 300, 508, {
          fontSize: 10,
          width: 360,
        }),
      ],
    },
    // Page 3: Technologies, methodology, and system-flow diagram
    {
      pageNumber: 3,
      widthPt: W,
      heightPt: H,
      links: [],
      images: [makeSampleImage('system-flow-diagram', 510, 130, 390, 260)],
      spans: [
        span('SIH 2026 · Terra Sentinel', 740, 20, { fontSize: 10, width: 160 }),
        span('Technologies & Methodology', 60, 62, { fontSize: 22, bold: true, width: 420 }),
        span('Core Stack', 60, 130, { fontSize: 14, bold: true, width: 180 }),
        span('• PyTorch Geometric & Sentinel-2 SAR imagery', 60, 156, { fontSize: 11, width: 380 }),
        span('• Next.js command dashboard with offline tiles', 60, 176, { fontSize: 11, width: 380 }),
        span('• ESP32 edge gateway with encrypted MQTT', 60, 196, { fontSize: 11, width: 380 }),
        span('Smart India Hackathon 2026 · Team Terra Sentinel · Page 3', 300, 508, {
          fontSize: 10,
          width: 360,
        }),
      ],
    },
    // Page 4: Feasibility data table and Impact & Benefits
    {
      pageNumber: 4,
      widthPt: W,
      heightPt: H,
      links: [],
      images: [],
      spans: [
        span('SIH 2026 · Terra Sentinel', 740, 20, { fontSize: 10, width: 160 }),
        span('Feasibility & Impact Analysis', 60, 62, { fontSize: 22, bold: true, width: 420 }),
        // Feasibility table
        span('Category', 60, 120, { fontSize: 11, bold: true, width: 180 }),
        span('Assessment', 340, 120, { fontSize: 11, bold: true, width: 240 }),
        span('Impact Score', 680, 120, { fontSize: 11, bold: true, width: 140 }),
        span('Technical Feasibility', 60, 146, { fontSize: 11, width: 180 }),
        span('Proven LoRa + Open Satellite APIs', 340, 146, { fontSize: 11, width: 250 }),
        span('94% Ready', 680, 146, { fontSize: 11, width: 120 }),
        span('Economic Viability', 60, 172, { fontSize: 11, width: 180 }),
        span('Low BOM cost under INR 3,500', 340, 172, { fontSize: 11, width: 240 }),
        span('High ROI', 680, 172, { fontSize: 11, width: 120 }),
        span('Community Impact', 60, 198, { fontSize: 11, width: 180 }),
        span('Protects 120+ hill districts', 340, 198, { fontSize: 11, width: 240 }),
        span('Critical', 680, 198, { fontSize: 11, width: 120 }),
        span('Smart India Hackathon 2026 · Team Terra Sentinel · Page 4', 300, 508, {
          fontSize: 10,
          width: 360,
        }),
      ],
    },
    // Page 5: Research references & clickable hyperlinks
    {
      pageNumber: 5,
      widthPt: W,
      heightPt: H,
      images: [],
      links: [
        { x: 60, y: 128, width: 320, height: 18, url: 'https://sih.gov.in' },
        { x: 60, y: 158, width: 360, height: 18, url: 'https://earthdata.nasa.gov' },
      ],
      spans: [
        span('SIH 2026 · Terra Sentinel', 740, 20, { fontSize: 10, width: 160 }),
        span('Research References & Links', 60, 62, { fontSize: 22, bold: true, width: 420 }),
        span('Smart India Hackathon Problem Portal', 60, 130, { fontSize: 12, width: 310 }),
        span('NASA Earthdata Landslide Catalog', 60, 160, { fontSize: 12, width: 340 }),
        span('Open Benchmark Paper: https://arxiv.org/abs/2601.04210', 60, 190, {
          fontSize: 12,
          width: 440,
        }),
        span('Smart India Hackathon 2026 · Team Terra Sentinel · Page 5', 300, 508, {
          fontSize: 10,
          width: 360,
        }),
      ],
    },
    // Page 6: Final summary & tagline
    {
      pageNumber: 6,
      widthPt: W,
      heightPt: H,
      links: [],
      images: [],
      spans: [
        span('SIH 2026 · Terra Sentinel', 740, 20, { fontSize: 10, width: 160 }),
        span('Building Resilient Communities Together', 180, 180, {
          fontSize: 26,
          bold: true,
          width: 600,
        }),
        span('Terra Sentinel: Protecting Lives Before Disasters Strike.', 240, 235, {
          fontSize: 15,
          italic: true,
          width: 480,
        }),
        span('Smart India Hackathon 2026 · Team Terra Sentinel · Page 6', 300, 508, {
          fontSize: 10,
          width: 360,
        }),
      ],
    },
  ];

  // ── Verify MODE A: Editable Word ──
  const analyzed = analyzeDocumentLayout(terraSentinelPages);
  assert.equal(analyzed.pages.length, 6, 'Expected all 6 pages reconstructed');
  assert.equal(analyzed.totalImages, 3, 'Expected SIH logo + brain illustration + system-flow diagram');
  assert.ok(analyzed.totalLinks >= 3, `Expected >= 3 hyperlinks, got ${analyzed.totalLinks}`);
  assert.ok(analyzed.totalTables >= 2, 'Expected 3-card block on page 2 + feasibility table on page 4');

  // Verify repeating headers and footers were promoted out of body text
  assert.equal(analyzed.pages[0].headerText, 'SIH 2026 · Terra Sentinel');
  assert.ok(analyzed.pages[0].footerText?.includes('Team Terra Sentinel'));

  // Verify Page 2 cards are reconstructed as 3 separate columns/cards
  const p2Cards = analyzed.pages[1].elements.find((e) => e.kind === 'table');
  assert.ok(p2Cards && p2Cards.kind === 'table');
  assert.equal(p2Cards.colWidthsPt.length, 3, 'Page 2 must preserve all 3 solution cards separately');

  // Verify Page 4 feasibility table is a real data table with 4 rows
  const p4Table = analyzed.pages[3].elements.find((e) => e.kind === 'table');
  assert.ok(p4Table && p4Table.kind === 'table');
  assert.equal(p4Table.variant, 'data-table');
  assert.equal(p4Table.rows.length, 4);

  const editableDocx = await buildEditableDocxBytes(analyzed, { preservePageBreaks: true });
  const editableInspected = await inspectDocxZip(editableDocx);
  const editableDrawings = editableInspected.documentXml.match(/<w:drawing>/g) || [];
  assert.equal(editableDrawings.length, 3, 'All 3 Terra Sentinel figures must be placed as Word drawings');
  assert.equal(editableInspected.mediaFiles.length, 3, 'All 3 distinct Terra Sentinel figures must be embedded');
  assert.ok(editableInspected.headerXmls.length >= 1, 'Expected real OOXML header files');
  assert.ok(editableInspected.footerXmls.length >= 1, 'Expected real OOXML footer files');
  assert.ok(
    editableInspected.relsXml.includes('https://sih.gov.in'),
    'Expected https://sih.gov.in hyperlink relationship'
  );
  assert.ok(
    editableInspected.relsXml.includes('https://earthdata.nasa.gov'),
    'Expected https://earthdata.nasa.gov hyperlink relationship'
  );
  assert.ok(
    editableInspected.relsXml.includes('https://arxiv.org/abs/2601.04210'),
    'Expected inline URL auto-linked in relationship XML'
  );
  // Exact 16:9 landscape slide dimensions: 960pt*20 = 19200, 540pt*20 = 10800
  assert.ok(editableInspected.documentXml.includes('w:w="19200"'), 'Landscape width must be 19200 twips');
  assert.ok(editableInspected.documentXml.includes('w:h="10800"'), 'Landscape height must be 10800 twips');
  assert.ok(
    editableInspected.documentXml.includes('w:orient="landscape"'),
    '16:9 pages must keep landscape orientation'
  );

  // ── Verify MODE B: Original Layout Word ──
  const renderedSlides: RenderedPdfPageImage[] = Array.from({ length: 6 }, (_, i) => ({
    pageNumber: i + 1,
    widthPt: W,
    heightPt: H,
    pixelWidth: 2667, // 960pt at 200 DPI
    pixelHeight: 1500, // 540pt at 200 DPI
    bytes: createSolidPng(i, i + 2, i + 4),
    type: 'png',
  }));

  const originalLayoutDocx = await buildOriginalLayoutDocxBytes(renderedSlides);
  const origInspected = await inspectDocxZip(originalLayoutDocx);
  const origDrawings = origInspected.documentXml.match(/<w:drawing>/g) || [];
  assert.equal(origDrawings.length, 6, 'Original Layout must place all 6 full-page drawings');
  assert.equal(origInspected.mediaFiles.length, 6, 'Original Layout must embed all 6 distinct page images');
  assert.ok(origInspected.documentXml.includes('w:w="19200"'));
  assert.ok(origInspected.documentXml.includes('w:h="10800"'));
  assert.ok(origInspected.documentXml.includes('w:orient="landscape"'));
  assert.ok(origInspected.documentXml.includes('w:top="0"'));
  assert.ok(origInspected.documentXml.includes('w:bottom="0"'));
  assert.ok(origInspected.documentXml.includes('w:left="0"'));
  assert.ok(origInspected.documentXml.includes('w:right="0"'));
  // Verify 6 Word sections (<w:sectPr>) for strict 1 PDF page = 1 Word page fidelity
  const sectPrMatches = origInspected.documentXml.match(/<w:sectPr\b/g) || [];
  assert.equal(sectPrMatches.length, 6, 'Expected 6 Word sections matching 6 PDF pages 1:1');
});
