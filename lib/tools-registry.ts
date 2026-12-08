export type ToolCategory = 'organize' | 'convert' | 'optimize' | 'edit' | 'ai';

export type ToolIconName =
  | 'Layers'
  | 'Scissors'
  | 'Trash2'
  | 'FileOutput'
  | 'ArrowUpDown'
  | 'RotateCw'
  | 'LayoutGrid'
  | 'Image'
  | 'ImagePlus'
  | 'FileImage'
  | 'FileText'
  | 'FileType'
  | 'Minimize2'
  | 'Sliders'
  | 'Gauge'
  | 'Stamp'
  | 'Hash'
  | 'Type'
  | 'SquarePen'
  | 'Lock'
  | 'Unlock'
  | 'Sparkles'
  | 'MessageSquareText';

export interface ToolFaq {
  q: string;
  a: string;
}

export interface ToolHowToStep {
  title: string;
  detail: string;
}

export interface PdfToolDefinition {
  slug: string;
  title: string;
  shortTitle: string;
  shortDescription: string;
  category: ToolCategory;
  icon: ToolIconName;
  popular?: boolean;
  processingMode: 'local' | 'hybrid-ai';
  accept: string;
  allowedKinds: ('pdf' | 'jpg' | 'png' | 'docx')[];
  multiple: boolean;
  seoTitle: string;
  seoDescription: string;
  h1: string;
  subtitle: string;
  howToSteps: ToolHowToStep[];
  faqs: ToolFaq[];
  relatedSlugs: string[];
  limitationsNote?: string;
}

export const CATEGORY_META: Record<
  ToolCategory,
  { id: ToolCategory; label: string; description: string }
> = {
  organize: {
    id: 'organize',
    label: 'Organize PDF',
    description: 'Merge, split, reorder, extract, rotate, or remove pages in seconds.',
  },
  convert: {
    id: 'convert',
    label: 'Convert PDF',
    description: 'Convert between PDF, JPG, PNG, and Microsoft Word documents.',
  },
  optimize: {
    id: 'optimize',
    label: 'Optimize PDF',
    description: 'Reduce file size and clean document structure for fast sharing.',
  },
  edit: {
    id: 'edit',
    label: 'Edit & Security',
    description: 'Add text, images, watermarks, page numbers, or password encryption.',
  },
  ai: {
    id: 'ai',
    label: 'AI Document Tools',
    description: 'Optional AI-powered summarization, Q&A chat, translation, and table extraction.',
  },
};

export const PDF_TOOLS: PdfToolDefinition[] = [
  // ── ORGANIZE ───────────────────────────────────────────────────────────────
  {
    slug: 'merge-pdf',
    title: 'Merge PDF',
    shortTitle: 'Merge PDF',
    shortDescription: 'Combine multiple PDF documents into a single ordered file.',
    category: 'organize',
    icon: 'Layers',
    popular: true,
    processingMode: 'local',
    accept: '.pdf,application/pdf',
    allowedKinds: ['pdf'],
    multiple: true,
    seoTitle: 'Merge PDF Online Free – Combine PDF Files | PDFNova',
    seoDescription:
      'Combine multiple PDF files into one document directly in your browser. Drag to reorder pages with no file uploads and zero watermarks on PDFNova.',
    h1: 'Merge PDF Files Online',
    subtitle:
      'Select two or more PDF documents, arrange them in the exact order you want, and combine them into one clean file locally in your browser.',
    howToSteps: [
      {
        title: 'Add your PDF files',
        detail: 'Drag and drop two or more PDFs into the upload zone or click Browse Files.',
      },
      {
        title: 'Arrange the document order',
        detail: 'Use the move controls to place each PDF in the sequence you want in the final document.',
      },
      {
        title: 'Merge and download',
        detail: 'Click Merge PDF to generate one unified document and save it immediately to your device.',
      },
    ],
    faqs: [
      {
        q: 'Are my PDFs uploaded to a server when merging?',
        a: 'No. PDFNova merges your documents locally inside your web browser using client-side processing, so your files never leave your device.',
      },
      {
        q: 'Is there a limit on how many PDFs I can merge?',
        a: 'On the free tier, you can merge multiple PDF files up to 50 MB per file, subject only to your browser memory.',
      },
      {
        q: 'Will merging reduce the quality of my text or vector graphics?',
        a: 'No. Pages are copied losslessly at their original resolution, preserving selectable text, fonts, and vector artwork.',
      },
    ],
    relatedSlugs: ['split-pdf', 'organize-pdf', 'compress-pdf', 'reorder-pages'],
  },
  {
    slug: 'split-pdf',
    title: 'Split PDF',
    shortTitle: 'Split PDF',
    shortDescription: 'Separate one PDF into individual pages or custom page ranges.',
    category: 'organize',
    icon: 'Scissors',
    popular: true,
    processingMode: 'local',
    accept: '.pdf,application/pdf',
    allowedKinds: ['pdf'],
    multiple: false,
    seoTitle: 'Split PDF Online Free – Separate PDF Pages | PDFNova',
    seoDescription:
      'Split a PDF into separate files by page range or extract every page into a ZIP archive. Fast, private browser-based PDF splitting with PDFNova.',
    h1: 'Split PDF Into Separate Files',
    subtitle:
      'Divide a large PDF by custom page ranges or burst every page into individual PDF files packaged in a single ZIP archive.',
    howToSteps: [
      {
        title: 'Upload the source PDF',
        detail: 'Drop any multi-page PDF document into the workspace to inspect its total page count.',
      },
      {
        title: 'Choose ranges or all pages',
        detail: 'Enter comma-separated ranges such as 1-3, 4-6 or choose to split every page individually.',
      },
      {
        title: 'Download your split files',
        detail: 'Single ranges download directly as a PDF; multiple segments are bundled into a clean ZIP archive.',
      },
    ],
    faqs: [
      {
        q: 'How do I format custom split ranges?',
        a: 'Use hyphens for spans and commas for separate output files—for example, "1-3, 4-8, 9" produces three separate PDF files.',
      },
      {
        q: 'Does splitting modify my original file?',
        a: 'Never. PDFNova reads your file in browser memory and creates new output files while leaving your original untouched.',
      },
    ],
    relatedSlugs: ['extract-pages', 'remove-pages', 'merge-pdf', 'organize-pdf'],
  },
  {
    slug: 'remove-pages',
    title: 'Remove PDF Pages',
    shortTitle: 'Remove Pages',
    shortDescription: 'Delete unwanted pages from a PDF with visual page thumbnails.',
    category: 'organize',
    icon: 'Trash2',
    processingMode: 'local',
    accept: '.pdf,application/pdf',
    allowedKinds: ['pdf'],
    multiple: false,
    seoTitle: 'Remove PDF Pages Online Free – Delete Pages | PDFNova',
    seoDescription:
      'Delete specific pages from any PDF visually in your browser. Click thumbnails or enter page numbers to remove unwanted pages quickly with PDFNova.',
    h1: 'Remove Pages From a PDF',
    subtitle:
      'Preview every page of your PDF, select the pages you want to discard, and export a clean document without them.',
    howToSteps: [
      {
        title: 'Load your PDF document',
        detail: 'Upload a PDF to generate visual thumbnails of every page directly in your browser.',
      },
      {
        title: 'Mark pages for deletion',
        detail: 'Click individual page thumbnails or type a range of page numbers to mark them for removal.',
      },
      {
        title: 'Export the cleaned PDF',
        detail: 'Click Remove Selected Pages to download a new PDF containing only the pages you kept.',
      },
    ],
    faqs: [
      {
        q: 'Can I remove multiple non-consecutive pages at once?',
        a: 'Yes. Select as many pages as you want by clicking thumbnails or entering a list such as "2, 5-7, 11".',
      },
      {
        q: 'What if I accidentally select the wrong page?',
        a: 'Click the thumbnail again to deselect it, or use Clear Selection before processing.',
      },
    ],
    relatedSlugs: ['extract-pages', 'split-pdf', 'reorder-pages', 'organize-pdf'],
  },
  {
    slug: 'extract-pages',
    title: 'Extract PDF Pages',
    shortTitle: 'Extract Pages',
    shortDescription: 'Pull specific pages out of a PDF into a new file or ZIP.',
    category: 'organize',
    icon: 'FileOutput',
    processingMode: 'local',
    accept: '.pdf,application/pdf',
    allowedKinds: ['pdf'],
    multiple: false,
    seoTitle: 'Extract PDF Pages Online Free – Save Selected Pages | PDFNova',
    seoDescription:
      'Extract selected pages from a PDF into a new single PDF or individual files. Visual page picker with private local browser processing on PDFNova.',
    h1: 'Extract Specific Pages From a PDF',
    subtitle:
      'Pick the exact pages you need from a long report or manual and save them as one combined PDF or individual files.',
    howToSteps: [
      {
        title: 'Upload your PDF',
        detail: 'Drop a multi-page PDF to load visual previews of every page.',
      },
      {
        title: 'Select pages to extract',
        detail: 'Click the pages you want to keep or enter page numbers directly.',
      },
      {
        title: 'Choose output format and download',
        detail: 'Export selected pages merged into one new PDF or as separate PDFs inside a ZIP archive.',
      },
    ],
    faqs: [
      {
        q: 'What is the difference between Split PDF and Extract Pages?',
        a: 'Split PDF divides a document into sequential groups, while Extract Pages lets you visually pick individual pages anywhere in the file.',
      },
    ],
    relatedSlugs: ['split-pdf', 'remove-pages', 'merge-pdf', 'organize-pdf'],
  },
  {
    slug: 'reorder-pages',
    title: 'Reorder PDF Pages',
    shortTitle: 'Reorder Pages',
    shortDescription: 'Rearrange the sequence of pages inside any PDF visually.',
    category: 'organize',
    icon: 'ArrowUpDown',
    processingMode: 'local',
    accept: '.pdf,application/pdf',
    allowedKinds: ['pdf'],
    multiple: false,
    seoTitle: 'Reorder PDF Pages Online Free – Rearrange PDF | PDFNova',
    seoDescription:
      'Rearrange PDF pages in any order with visual thumbnails. Move pages forward, backward, or reverse the entire document locally in your browser.',
    h1: 'Reorder PDF Pages Visually',
    subtitle:
      'Fix out-of-order scans and reorganize report sections using visual page thumbnails and instant sequence controls.',
    howToSteps: [
      {
        title: 'Open your PDF',
        detail: 'Upload your document to inspect every page as an ordered thumbnail grid.',
      },
      {
        title: 'Move pages into order',
        detail: 'Use the left/right move buttons or reverse-order shortcut until every page is in place.',
      },
      {
        title: 'Save the reordered PDF',
        detail: 'Generate and download your reorganized PDF with zero quality loss.',
      },
    ],
    faqs: [
      {
        q: 'Does reordering pages change text searchability?',
        a: 'No. Every page is copied intact with its original text layer, fonts, and links preserved.',
      },
    ],
    relatedSlugs: ['organize-pdf', 'rotate-pdf', 'remove-pages', 'merge-pdf'],
  },
  {
    slug: 'rotate-pdf',
    title: 'Rotate PDF',
    shortTitle: 'Rotate PDF',
    shortDescription: 'Rotate all pages or specific PDF pages by 90°, 180°, or 270°.',
    category: 'organize',
    icon: 'RotateCw',
    popular: true,
    processingMode: 'local',
    accept: '.pdf,application/pdf',
    allowedKinds: ['pdf'],
    multiple: false,
    seoTitle: 'Rotate PDF Pages Online Free – Permanently Turn PDFs | PDFNova',
    seoDescription:
      'Rotate sideways or upside-down PDF pages permanently in your browser. Turn individual pages or the whole document 90°, 180°, or 270° with PDFNova.',
    h1: 'Rotate PDF Pages Permanently',
    subtitle:
      'Correct sideways scans and landscape sheets by rotating the entire document or adjusting individual pages with live visual preview.',
    howToSteps: [
      {
        title: 'Upload your PDF',
        detail: 'Drop a PDF to see live thumbnails of every page.',
      },
      {
        title: 'Rotate all or individual pages',
        detail: 'Use global rotate buttons or click rotate on individual pages until every page is upright.',
      },
      {
        title: 'Save your rotated PDF',
        detail: 'Export a permanently rotated PDF that opens upright in every PDF viewer.',
      },
    ],
    faqs: [
      {
        q: 'Are rotations saved permanently?',
        a: 'Yes. PDFNova updates each page rotation property inside the PDF structure so the new orientation sticks across all PDF readers.',
      },
    ],
    relatedSlugs: ['organize-pdf', 'reorder-pages', 'edit-pdf', 'merge-pdf'],
  },
  {
    slug: 'organize-pdf',
    title: 'Organize PDF',
    shortTitle: 'Organize PDF',
    shortDescription: 'Combine, reorder, rotate, duplicate, and delete pages in one workspace.',
    category: 'organize',
    icon: 'LayoutGrid',
    processingMode: 'local',
    accept: '.pdf,application/pdf',
    allowedKinds: ['pdf'],
    multiple: true,
    seoTitle: 'Organize PDF Pages Online Free – Visual PDF Organizer | PDFNova',
    seoDescription:
      'Organize pages across one or more PDF files. Reorder, rotate, duplicate, and remove pages in a visual workspace directly inside your browser.',
    h1: 'Organize PDF Pages in One Workspace',
    subtitle:
      'Upload one or multiple PDFs, then reorder, rotate, duplicate, or delete individual pages before exporting a clean final document.',
    howToSteps: [
      {
        title: 'Load one or more PDFs',
        detail: 'Upload a single document or combine multiple files into the page organizer grid.',
      },
      {
        title: 'Edit the page layout',
        detail: 'Move pages left or right, rotate individual sheets, duplicate pages, or remove extras.',
      },
      {
        title: 'Export unified PDF',
        detail: 'Save the finished page arrangement as one clean PDF document.',
      },
    ],
    faqs: [
      {
        q: 'Can I add a second PDF to an already-loaded document?',
        a: 'Yes. Use the Add More PDFs button at any time to append additional files into the same organizer canvas.',
      },
    ],
    relatedSlugs: ['merge-pdf', 'reorder-pages', 'rotate-pdf', 'remove-pages'],
  },

  // ── CONVERT ────────────────────────────────────────────────────────────────
  {
    slug: 'pdf-to-jpg',
    title: 'PDF to JPG',
    shortTitle: 'PDF to JPG',
    shortDescription: 'Render each PDF page into high-resolution JPG images.',
    category: 'convert',
    icon: 'Image',
    popular: true,
    processingMode: 'local',
    accept: '.pdf,application/pdf',
    allowedKinds: ['pdf'],
    multiple: false,
    seoTitle: 'PDF to JPG Converter Online Free – High Resolution | PDFNova',
    seoDescription:
      'Convert PDF pages to crisp JPG images in your browser. Choose DPI resolution and JPEG quality, then download single images or a ZIP archive free.',
    h1: 'Convert PDF Pages to JPG Images',
    subtitle:
      'Turn every page of your PDF into crisp, shareable JPG images at customizable resolution directly inside your browser.',
    howToSteps: [
      {
        title: 'Select your PDF file',
        detail: 'Drop a PDF into the converter to prepare page rendering.',
      },
      {
        title: 'Choose DPI and image quality',
        detail: 'Pick Standard (96 DPI), High (150 DPI), or Print (220 DPI) and fine-tune JPEG quality.',
      },
      {
        title: 'Download JPG or ZIP',
        detail: 'Single-page PDFs download directly as a .jpg file; multi-page PDFs download as an organized ZIP archive.',
      },
    ],
    faqs: [
      {
        q: 'Which resolution should I pick?',
        a: '150 DPI provides sharp readable text for slides and web sharing while keeping image sizes manageable. Choose 220 DPI for detailed charts.',
      },
    ],
    relatedSlugs: ['pdf-to-png', 'jpg-to-pdf', 'compress-pdf', 'pdf-to-word'],
  },
  {
    slug: 'jpg-to-pdf',
    title: 'JPG to PDF',
    shortTitle: 'JPG to PDF',
    shortDescription: 'Convert one or multiple JPG photos into a formatted PDF document.',
    category: 'convert',
    icon: 'ImagePlus',
    popular: true,
    processingMode: 'local',
    accept: '.jpg,.jpeg,image/jpeg',
    allowedKinds: ['jpg'],
    multiple: true,
    seoTitle: 'JPG to PDF Converter Online Free – Images to PDF | PDFNova',
    seoDescription:
      'Convert JPG and JPEG images to a clean PDF document locally in your browser. Adjust page size, orientation, and margins with zero watermarks.',
    h1: 'Convert JPG Images to PDF',
    subtitle:
      'Combine scans, receipts, or photos into a single neatly formatted PDF with customizable page size, orientation, and margins.',
    howToSteps: [
      {
        title: 'Upload JPG images',
        detail: 'Select one or multiple .jpg / .jpeg images and arrange their sequence.',
      },
      {
        title: 'Configure page layout',
        detail: 'Select Fit to Image, A4, or US Letter along with Portrait/Landscape orientation and margins.',
      },
      {
        title: 'Build and download PDF',
        detail: 'Click Convert to PDF to generate your multi-page document instantly.',
      },
    ],
    faqs: [
      {
        q: 'Are my photos re-compressed during conversion?',
        a: 'No. JPG images are embedded natively into the PDF stream without re-encoding loss.',
      },
    ],
    relatedSlugs: ['png-to-pdf', 'pdf-to-jpg', 'merge-pdf', 'compress-pdf'],
  },
  {
    slug: 'png-to-pdf',
    title: 'PNG to PDF',
    shortTitle: 'PNG to PDF',
    shortDescription: 'Turn PNG screenshots and graphics into a clean PDF file.',
    category: 'convert',
    icon: 'FileImage',
    processingMode: 'local',
    accept: '.png,image/png',
    allowedKinds: ['png'],
    multiple: true,
    seoTitle: 'PNG to PDF Converter Online Free – Lossless Quality | PDFNova',
    seoDescription:
      'Convert PNG screenshots, diagrams, and transparent graphics into a single PDF directly in your browser. Choose A4, Letter, or Fit-to-Image layout.',
    h1: 'Convert PNG Images to PDF',
    subtitle:
      'Package high-clarity PNG screenshots, UI mocks, and transparent artwork into a clean PDF document without leaving your browser.',
    howToSteps: [
      {
        title: 'Add PNG images',
        detail: 'Drop one or more PNG files and arrange them in the desired page order.',
      },
      {
        title: 'Set page format and margins',
        detail: 'Choose Fit to Image for exact pixel proportions, or standardize pages on A4 or US Letter.',
      },
      {
        title: 'Export PDF',
        detail: 'Generate and download your PDF immediately.',
      },
    ],
    faqs: [
      {
        q: 'Does PNG to PDF preserve sharp edges on screenshots?',
        a: 'Yes. PNG bitmaps are embedded losslessly into the PDF without JPEG artifacts.',
      },
    ],
    relatedSlugs: ['jpg-to-pdf', 'pdf-to-png', 'merge-pdf', 'add-images-to-pdf'],
  },
  {
    slug: 'pdf-to-png',
    title: 'PDF to PNG',
    shortTitle: 'PDF to PNG',
    shortDescription: 'Export crisp lossless PNG images from every page of your PDF.',
    category: 'convert',
    icon: 'Image',
    processingMode: 'local',
    accept: '.pdf,application/pdf',
    allowedKinds: ['pdf'],
    multiple: false,
    seoTitle: 'PDF to PNG Converter Online Free – Lossless Export | PDFNova',
    seoDescription:
      'Convert PDF pages into lossless PNG images directly in your browser. Ideal for crisp text, diagrams, and technical drawings with zero uploads.',
    h1: 'Convert PDF Pages to Lossless PNG',
    subtitle:
      'Render PDF pages to crisp, artifact-free PNG images—ideal for technical charts, invoices, and sharp typography.',
    howToSteps: [
      {
        title: 'Upload your PDF',
        detail: 'Select the PDF document you want to convert into PNG images.',
      },
      {
        title: 'Select output resolution',
        detail: 'Choose between 96 DPI, 150 DPI, or 220 DPI rendering clarity.',
      },
      {
        title: 'Download PNG or ZIP archive',
        detail: 'Save a single PNG directly or download all pages neatly numbered inside a ZIP file.',
      },
    ],
    faqs: [
      {
        q: 'When should I use PDF to PNG instead of PDF to JPG?',
        a: 'Use PNG for sharp diagrams, text screenshots, and line art. Use JPG for photo-heavy PDFs where smaller image sizes matter more.',
      },
    ],
    relatedSlugs: ['pdf-to-jpg', 'png-to-pdf', 'pdf-to-word', 'compress-pdf'],
  },
  {
    slug: 'word-to-pdf',
    title: 'Word to PDF',
    shortTitle: 'Word to PDF',
    shortDescription: 'Convert DOCX Word documents into clean, paginated PDF files.',
    category: 'convert',
    icon: 'FileText',
    popular: true,
    processingMode: 'local',
    accept: '.docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    allowedKinds: ['docx'],
    multiple: false,
    seoTitle: 'Word to PDF Converter Online Free – DOCX to PDF | PDFNova',
    seoDescription:
      'Convert Microsoft Word (.docx) files into clean paginated PDF documents directly in your browser with no file uploads using PDFNova.',
    h1: 'Convert Word (DOCX) to PDF',
    subtitle:
      'Extract document structure, headings, lists, and paragraphs from .docx files and generate a clean, ready-to-share PDF locally.',
    howToSteps: [
      {
        title: 'Upload your DOCX file',
        detail: 'Select a modern Microsoft Word (.docx) document from your computer.',
      },
      {
        title: 'Preview extracted structure',
        detail: 'PDFNova parses headings, paragraphs, and bullet lists locally in your browser.',
      },
      {
        title: 'Download formatted PDF',
        detail: 'Export a crisp, paginated A4 PDF document ready for printing or sharing.',
      },
    ],
    faqs: [
      {
        q: 'Which Word formats are supported?',
        a: 'Modern OpenXML Word documents (.docx) are supported directly in the browser. Legacy binary .doc files should be saved as .docx first.',
      },
      {
        q: 'How are complex layouts handled?',
        a: 'Headings, body paragraphs, and lists convert cleanly into paginated PDF text. Complex floating text boxes, embedded macros, or custom desktop fonts are normalized to standard clean typography.',
      },
    ],
    limitationsNote:
      'Browser-based conversion converts headings, paragraphs, and lists from .docx into a clean paginated PDF. Complex floating WordArt, macros, or multi-column desktop publishing layouts are simplified to standard document flow.',
    relatedSlugs: ['pdf-to-word', 'merge-pdf', 'compress-pdf', 'add-page-numbers'],
  },
  {
    slug: 'pdf-to-word',
    title: 'PDF to Word',
    shortTitle: 'PDF to Word',
    shortDescription: 'Convert PDFs into Editable Word or visual Original Layout DOCX files.',
    category: 'convert',
    icon: 'FileType',
    popular: true,
    processingMode: 'local',
    accept: '.pdf,application/pdf',
    allowedKinds: ['pdf'],
    multiple: false,
    seoTitle: 'PDF to Word Converter Online Free – PDF to DOCX | PDFNova',
    seoDescription:
      'Convert PDF to Microsoft Word (.docx) locally in your browser. Choose Editable Word for tables and text, or Original Layout for exact visual fidelity.',
    h1: 'Convert PDF to Word (DOCX)',
    subtitle:
      'Reconstruct headings, paragraphs, columns, tables, links, and images into an Editable Word document — or preserve exact slide and visual fidelity with Original Layout mode.',
    howToSteps: [
      {
        title: 'Upload your PDF document',
        detail: 'Drop any PDF file up to 50 MB. Password-protected PDFs can be unlocked with your authorized password during conversion.',
      },
      {
        title: 'Choose Editable Word or Original Layout',
        detail: 'Pick Editable Word to edit reconstructed paragraphs, tables, and columns, or Original Layout to preserve exact illustrations, logos, and visual design.',
      },
      {
        title: 'Download your valid DOCX file',
        detail: 'Save the verified .docx file and open it immediately in Microsoft Word, LibreOffice Writer, or Google Docs.',
      },
    ],
    faqs: [
      {
        q: 'What is the difference between Editable Word and Original Layout?',
        a: 'Editable Word reconstructs headings, paragraphs, tables, columns, hyperlinks, headers, footers, and extracted images as native Word elements you can edit. Original Layout renders each PDF page at high resolution onto matching Word page dimensions so complex decks, diagrams, and branding look identical to the PDF, though text inside those page images cannot be edited.',
      },
      {
        q: 'Does PDF to Word work on scanned image-only PDFs or presentation decks?',
        a: 'Yes. Original Layout mode preserves scanned pages and visual pitch decks 1:1 with exact aspect ratio. In Editable Word mode, pages without an embedded selectable text layer are preserved as embedded images with a clear notice rather than producing blank pages.',
      },
    ],
    limitationsNote:
      'Editable Word reconstructs native text, tables, columns, hyperlinks, and embedded raster images locally in your browser; intricate custom vector illustrations or overlapping desktop-publishing layouts may shift slightly compared to the PDF. Use Original Layout mode whenever exact pixel-accurate appearance is more important than inline text editing.',
    relatedSlugs: ['word-to-pdf', 'pdf-summarizer', 'pdf-to-jpg', 'compress-pdf'],
  },

  // ── OPTIMIZE ───────────────────────────────────────────────────────────────
  {
    slug: 'compress-pdf',
    title: 'Compress PDF',
    shortTitle: 'Compress PDF',
    shortDescription: 'Shrink PDF file size for email and web with clear size savings.',
    category: 'optimize',
    icon: 'Minimize2',
    popular: true,
    processingMode: 'local',
    accept: '.pdf,application/pdf',
    allowedKinds: ['pdf'],
    multiple: false,
    seoTitle: 'Compress PDF Online Free – Shrink PDF Size | PDFNova',
    seoDescription:
      'Compress PDF files right in your browser. Pick lossless structural cleanup, balanced compression, or maximum reduction and see exact byte savings.',
    h1: 'Compress PDF File Size Online',
    subtitle:
      'Reduce heavy PDF documents for email attachments and portals with selectable lossless structural optimization or high-efficiency image compression.',
    howToSteps: [
      {
        title: 'Upload your heavy PDF',
        detail: 'Drop a PDF file up to 50 MB into the browser workspace.',
      },
      {
        title: 'Choose compression level',
        detail: 'Pick Lossless Cleanup (preserves selectable text), Balanced (144 DPI), or Strong (96 DPI) for heavy scans.',
      },
      {
        title: 'Compare size and download',
        detail: 'Inspect exact before-and-after file sizes and download your compressed PDF.',
      },
    ],
    faqs: [
      {
        q: 'Does Balanced or Strong compression keep text selectable?',
        a: 'Lossless Structural mode preserves 100% selectable vector text. Balanced and Strong modes optimize heavy page graphics by rasterizing pages at tuned DPI/JPEG quality, which achieves major size reductions on scanned and image-heavy PDFs.',
      },
      {
        q: 'What if my PDF is already tightly compressed?',
        a: 'PDFNova compares the output byte size against the original and lets you know transparently if the document is already near its minimum size.',
      },
    ],
    relatedSlugs: ['reduce-pdf-size', 'optimize-pdf', 'merge-pdf', 'pdf-to-jpg'],
  },
  {
    slug: 'optimize-pdf',
    title: 'Optimize PDF',
    shortTitle: 'Optimize PDF',
    shortDescription: 'Clean metadata, rewrite object streams, and streamline PDF structure.',
    category: 'optimize',
    icon: 'Sliders',
    processingMode: 'local',
    accept: '.pdf,application/pdf',
    allowedKinds: ['pdf'],
    multiple: false,
    seoTitle: 'Optimize PDF Online Free – Clean & Streamline PDF | PDFNova',
    seoDescription:
      'Optimize PDF structure by stripping hidden metadata, removing redundant incremental saves, and compacting object streams locally in your browser.',
    h1: 'Optimize PDF Structure & Metadata',
    subtitle:
      'Clean up bloated PDF internals, strip hidden author metadata for privacy, and rewrite compact object streams without degrading visual quality.',
    howToSteps: [
      {
        title: 'Upload your PDF',
        detail: 'Select a PDF document to analyze its file size and page count.',
      },
      {
        title: 'Configure cleanup options',
        detail: 'Toggle metadata stripping (author, creator, producer) and compact object stream serialization.',
      },
      {
        title: 'Download optimized file',
        detail: 'Save the streamlined, privacy-cleaned PDF immediately.',
      },
    ],
    faqs: [
      {
        q: 'Why strip PDF metadata?',
        a: 'Many PDFs retain internal author names, software versions, and creation timestamps. Stripping metadata reduces file clutter and improves privacy before sharing externally.',
      },
    ],
    relatedSlugs: ['compress-pdf', 'reduce-pdf-size', 'protect-pdf', 'merge-pdf'],
  },
  {
    slug: 'reduce-pdf-size',
    title: 'Reduce PDF File Size',
    shortTitle: 'Reduce Size',
    shortDescription: 'Quickly shrink oversized PDFs to meet upload and email size limits.',
    category: 'optimize',
    icon: 'Gauge',
    processingMode: 'local',
    accept: '.pdf,application/pdf',
    allowedKinds: ['pdf'],
    multiple: false,
    seoTitle: 'Reduce PDF File Size Online Free – Email Ready | PDFNova',
    seoDescription:
      'Reduce PDF file size quickly for job portals, government uploads, and email limits. Choose Light, Standard, or Maximum reduction directly in your browser.',
    h1: 'Reduce PDF File Size for Fast Sharing',
    subtitle:
      'Meet strict email and upload portal size limits using preset reduction profiles tailored for scans, portfolios, and forms.',
    howToSteps: [
      {
        title: 'Drop your oversized PDF',
        detail: 'Upload any PDF document up to 50 MB.',
      },
      {
        title: 'Pick a reduction preset',
        detail: 'Select Light (lossless cleanup), Standard (recommended for forms & scans), or Maximum (smallest footprint).',
      },
      {
        title: 'Verify savings and download',
        detail: 'Check the exact percentage saved before downloading your smaller PDF.',
      },
    ],
    faqs: [
      {
        q: 'Which preset works best for scanned forms and IDs?',
        a: 'Standard reduction (144 DPI) keeps forms crisp and legible while often cutting scanned PDF sizes by 50–80%.',
      },
    ],
    relatedSlugs: ['compress-pdf', 'optimize-pdf', 'split-pdf', 'jpg-to-pdf'],
  },

  // ── EDIT & SECURITY ────────────────────────────────────────────────────────
  {
    slug: 'add-watermark',
    title: 'Add Watermark',
    shortTitle: 'Add Watermark',
    shortDescription: 'Stamp customizable text watermarks across every PDF page.',
    category: 'edit',
    icon: 'Stamp',
    popular: true,
    processingMode: 'local',
    accept: '.pdf,application/pdf',
    allowedKinds: ['pdf'],
    multiple: false,
    seoTitle: 'Add Watermark to PDF Online Free – Custom Stamp | PDFNova',
    seoDescription:
      'Add custom text watermarks to PDF documents in your browser. Control font size, opacity, angle, color, and tiled placement with live preview.',
    h1: 'Add a Custom Watermark to PDF',
    subtitle:
      'Protect drafts, confidential reports, and invoices with customizable centered or tiled text watermarks applied across every page.',
    howToSteps: [
      {
        title: 'Upload your PDF',
        detail: 'Drop a PDF into the editor to preview the watermark overlay.',
      },
      {
        title: 'Style your watermark',
        detail: 'Set watermark text (e.g., CONFIDENTIAL or DRAFT), font size, opacity, color, angle, and placement.',
      },
      {
        title: 'Apply and download',
        detail: 'Burn the watermark cleanly into every page and save the updated PDF.',
      },
    ],
    faqs: [
      {
        q: 'Can I tile the watermark diagonally across the entire page?',
        a: 'Yes. Choose the Diagonal Tile layout option to repeat your watermark evenly across each page.',
      },
    ],
    relatedSlugs: ['add-page-numbers', 'protect-pdf', 'edit-pdf', 'add-text-to-pdf'],
  },
  {
    slug: 'add-page-numbers',
    title: 'Add Page Numbers',
    shortTitle: 'Page Numbers',
    shortDescription: 'Insert clean, consistent page numbering on every PDF page.',
    category: 'edit',
    icon: 'Hash',
    processingMode: 'local',
    accept: '.pdf,application/pdf',
    allowedKinds: ['pdf'],
    multiple: false,
    seoTitle: 'Add Page Numbers to PDF Online Free | PDFNova',
    seoDescription:
      'Insert automatic page numbers into your PDF document. Choose position, numbering format, starting number, and font size locally in your browser.',
    h1: 'Add Page Numbers to a PDF',
    subtitle:
      'Number long reports, legal briefs, and academic papers automatically with customizable position, starting offset, and label style.',
    howToSteps: [
      {
        title: 'Select your PDF',
        detail: 'Upload the PDF document that needs numbering.',
      },
      {
        title: 'Configure numbering style',
        detail: 'Pick header or footer position, format (1, 1 / N, or Page 1 of N), start number, and whether to skip the cover page.',
      },
      {
        title: 'Generate numbered PDF',
        detail: 'Apply crisp vector typography page numbers and download instantly.',
      },
    ],
    faqs: [
      {
        q: 'Can I skip numbering on the cover page?',
        a: 'Yes. Enable "Skip first page (cover)" so numbering starts neatly on page 2.',
      },
    ],
    relatedSlugs: ['add-watermark', 'merge-pdf', 'edit-pdf', 'organize-pdf'],
  },
  {
    slug: 'add-text-to-pdf',
    title: 'Add Text to PDF',
    shortTitle: 'Add Text',
    shortDescription: 'Click anywhere on a PDF page to place formatted text annotations.',
    category: 'edit',
    icon: 'Type',
    processingMode: 'local',
    accept: '.pdf,application/pdf',
    allowedKinds: ['pdf'],
    multiple: false,
    seoTitle: 'Add Text to PDF Online Free – Fill & Annotate | PDFNova',
    seoDescription:
      'Type and place text anywhere on a PDF page directly in your browser. Fill out forms, add notes, customize font size and color, and save cleanly.',
    h1: 'Add Text Anywhere on a PDF',
    subtitle:
      'Click directly on any page preview to place custom text annotations, fill non-interactive forms, and save a crisp PDF.',
    howToSteps: [
      {
        title: 'Upload your PDF',
        detail: 'Open your document to view an interactive preview of each page.',
      },
      {
        title: 'Click to place text',
        detail: 'Type your text, set size and color, and click the exact position on the page preview where it should appear.',
      },
      {
        title: 'Save your annotated PDF',
        detail: 'Embed all text annotations cleanly as crisp vector text inside the PDF.',
      },
    ],
    faqs: [
      {
        q: 'Can I add multiple text items across different pages?',
        a: 'Yes. Switch between pages using the page selector and place as many text blocks as needed before saving.',
      },
    ],
    relatedSlugs: ['edit-pdf', 'add-images-to-pdf', 'add-watermark', 'add-page-numbers'],
  },
  {
    slug: 'add-images-to-pdf',
    title: 'Add Images to PDF',
    shortTitle: 'Add Images',
    shortDescription: 'Insert logos, signatures, or photos directly onto any PDF page.',
    category: 'edit',
    icon: 'ImagePlus',
    processingMode: 'local',
    accept: '.pdf,application/pdf',
    allowedKinds: ['pdf'],
    multiple: false,
    seoTitle: 'Add Images to PDF Online Free – Insert Logos & Stamps | PDFNova',
    seoDescription:
      'Place PNG or JPG images, company logos, or scanned signatures onto any PDF page with live visual placement directly in your browser.',
    h1: 'Insert Images, Logos, or Signatures Into PDF',
    subtitle:
      'Upload a PDF, attach a PNG or JPG image, click on the page preview to position and resize it, and export your updated document.',
    howToSteps: [
      {
        title: 'Upload your PDF document',
        detail: 'Load the PDF page you want to annotate.',
      },
      {
        title: 'Attach and place your image',
        detail: 'Choose a PNG or JPG image, adjust width scale, and click on the page preview to set its exact position.',
      },
      {
        title: 'Export updated PDF',
        detail: 'Embed the image natively into the PDF and download immediately.',
      },
    ],
    faqs: [
      {
        q: 'Are transparent PNG signatures supported?',
        a: 'Yes. Transparent PNG files retain full alpha transparency when placed over PDF content.',
      },
    ],
    relatedSlugs: ['edit-pdf', 'add-text-to-pdf', 'png-to-pdf', 'add-watermark'],
  },
  {
    slug: 'edit-pdf',
    title: 'Edit PDF',
    shortTitle: 'Edit PDF',
    shortDescription: 'Add text, insert images or signatures, and rotate pages in one editor.',
    category: 'edit',
    icon: 'SquarePen',
    popular: true,
    processingMode: 'local',
    accept: '.pdf,application/pdf',
    allowedKinds: ['pdf'],
    multiple: false,
    seoTitle: 'Edit PDF Online Free – Add Text, Images & Rotate | PDFNova',
    seoDescription:
      'Edit PDF documents directly in your browser. Place text annotations, insert PNG/JPG images or signatures, and rotate pages with live visual preview.',
    h1: 'Edit PDF Online in Your Browser',
    subtitle:
      'An all-in-one visual PDF editor for placing text, stamping images or signatures, and adjusting page rotation—with zero server uploads.',
    howToSteps: [
      {
        title: 'Open your PDF in the editor',
        detail: 'Upload any PDF to render an interactive live preview of every page.',
      },
      {
        title: 'Add text, images, or rotate',
        detail: 'Switch between Text, Image, and Rotate tools and click directly on the canvas to position edits.',
      },
      {
        title: 'Save edited PDF',
        detail: 'Apply all edits cleanly and download your finalized PDF file.',
      },
    ],
    faqs: [
      {
        q: 'Can I edit existing embedded paragraphs inside a PDF?',
        a: 'Browser PDF editing allows adding new text overlays, placing images/signatures, and rotating pages cleanly. For deep paragraph re-flow editing, convert to Word using PDF to Word first.',
      },
    ],
    relatedSlugs: ['add-text-to-pdf', 'add-images-to-pdf', 'add-watermark', 'rotate-pdf'],
  },
  {
    slug: 'protect-pdf',
    title: 'Protect PDF',
    shortTitle: 'Protect PDF',
    shortDescription: 'Encrypt a PDF with a password using standard 128-bit PDF security.',
    category: 'edit',
    icon: 'Lock',
    processingMode: 'local',
    accept: '.pdf,application/pdf',
    allowedKinds: ['pdf'],
    multiple: false,
    seoTitle: 'Protect PDF With Password Online Free – Encrypt PDF | PDFNova',
    seoDescription:
      'Password-protect PDF files locally in your browser using standard 128-bit PDF encryption. Require a password to open sensitive documents safely.',
    h1: 'Password-Protect a PDF Locally',
    subtitle:
      'Lock confidential contracts, statements, and personal documents with a required open password using client-side 128-bit PDF encryption.',
    howToSteps: [
      {
        title: 'Upload your PDF',
        detail: 'Choose the document you want to lock—it stays strictly inside your browser.',
      },
      {
        title: 'Set a strong password',
        detail: 'Enter and confirm the open password (and optional owner permissions password).',
      },
      {
        title: 'Encrypt and download',
        detail: 'Generate an encrypted PDF that prompts viewers for the password before opening.',
      },
    ],
    faqs: [
      {
        q: 'Does PDFNova ever see or store my password?',
        a: 'No. Encryption runs completely inside your browser memory. Neither your file nor your password is sent over the internet.',
      },
      {
        q: 'What encryption standard is used?',
        a: 'PDFNova applies the ISO 32000 PDF Standard Security Handler (Revision 3, 128-bit RC4), compatible with Adobe Acrobat, Chrome, macOS Preview, and mobile PDF viewers.',
      },
    ],
    relatedSlugs: ['unlock-pdf', 'add-watermark', 'optimize-pdf', 'compress-pdf'],
  },
  {
    slug: 'unlock-pdf',
    title: 'Unlock PDF',
    shortTitle: 'Unlock PDF',
    shortDescription: 'Remove password protection from a PDF when you have the authorized password.',
    category: 'edit',
    icon: 'Unlock',
    processingMode: 'local',
    accept: '.pdf,application/pdf',
    allowedKinds: ['pdf'],
    multiple: false,
    seoTitle: 'Unlock PDF Online Free – Remove PDF Password | PDFNova',
    seoDescription:
      'Remove password prompts from PDFs you are authorized to access. Enter the document password locally in your browser to save an unlocked PDF copy.',
    h1: 'Unlock a Password-Protected PDF',
    subtitle:
      'Save an unlocked copy of a password-protected PDF that you are authorized to open so you do not have to re-type the password every time.',
    howToSteps: [
      {
        title: 'Upload the protected PDF',
        detail: 'Drop your password-protected PDF into the browser workspace.',
      },
      {
        title: 'Enter the authorized password',
        detail: 'Provide the document password so your browser can verify and decrypt the pages locally.',
      },
      {
        title: 'Download the unlocked PDF',
        detail: 'Export a clean, unencrypted PDF copy ready for merging, printing, or archiving.',
      },
    ],
    faqs: [
      {
        q: 'Can this tool crack unknown passwords?',
        a: 'No. PDFNova only unlocks encrypted PDFs when you provide the valid authorized password (or removes simple owner-only restriction flags on readable documents).',
      },
    ],
    limitationsNote:
      'Requires the valid document password for user-encrypted PDFs. For strongly encrypted PDFs whose streams cannot be directly rewritten without native C++ libraries, pages are decrypted locally via PDF.js and rebuilt cleanly at crisp 180 DPI so the unlocked file opens reliably everywhere.',
    relatedSlugs: ['protect-pdf', 'merge-pdf', 'compress-pdf', 'split-pdf'],
  },

  // ── AI DOCUMENT TOOLS ──────────────────────────────────────────────────────
  {
    slug: 'pdf-summarizer',
    title: 'AI PDF Summarizer',
    shortTitle: 'AI Summarizer',
    shortDescription: 'Generate executive summaries, key points, translations, and tables from PDFs.',
    category: 'ai',
    icon: 'Sparkles',
    popular: true,
    processingMode: 'hybrid-ai',
    accept: '.pdf,application/pdf',
    allowedKinds: ['pdf'],
    multiple: false,
    seoTitle: 'AI PDF Summarizer Online – Summarize Long PDFs | PDFNova',
    seoDescription:
      'Summarize lengthy PDF reports, research papers, and contracts into concise bullet points, key takeaways, and extracted tables using optional AI tools.',
    h1: 'AI PDF Summarizer & Document Insights',
    subtitle:
      'Extract text locally in your browser, then generate structured summaries, key takeaways, translations, or CSV tables with optional AI processing.',
    howToSteps: [
      {
        title: 'Upload your PDF document',
        detail: 'PDFNova extracts selectable text locally in your browser so you can inspect it first.',
      },
      {
        title: 'Choose an AI analysis mode',
        detail: 'Pick Executive Summary, Bullet Overview, Key Points, Translate, or Extract Tables.',
      },
      {
        title: 'Review and export results',
        detail: 'Copy formatted summaries or download extracted tables directly as CSV.',
      },
    ],
    faqs: [
      {
        q: 'How does privacy work for AI tools compared to core PDF tools?',
        a: 'Core PDF tools run 100% locally in your browser. AI tools extract text locally and send only the extracted text to our server AI endpoint on demand—documents are never permanently stored or logged.',
      },
      {
        q: 'Do core PDF tools still work if AI is disabled?',
        a: 'Yes. All 23 core PDF tools operate completely independently without any AI API key.',
      },
    ],
    relatedSlugs: ['chat-with-pdf', 'pdf-to-word', 'compress-pdf', 'merge-pdf'],
  },
  {
    slug: 'chat-with-pdf',
    title: 'Chat with PDF',
    shortTitle: 'Chat with PDF',
    shortDescription: 'Ask specific questions and get grounded answers from any uploaded PDF.',
    category: 'ai',
    icon: 'MessageSquareText',
    processingMode: 'hybrid-ai',
    accept: '.pdf,application/pdf',
    allowedKinds: ['pdf'],
    multiple: false,
    seoTitle: 'Chat With PDF Online – Ask Questions About Documents | PDFNova',
    seoDescription:
      'Ask questions about contracts, manuals, and research papers and receive grounded answers referencing your uploaded PDF pages using PDFNova AI Tools.',
    h1: 'Chat With Your PDF Document',
    subtitle:
      'Ask targeted questions across multi-page reports, agreements, and textbooks with grounded answers linked to your document text.',
    howToSteps: [
      {
        title: 'Upload a text-based PDF',
        detail: 'Your browser extracts page-indexed text locally with full visibility into character count.',
      },
      {
        title: 'Ask any question',
        detail: 'Type a specific question or select a suggested prompt to query the document.',
      },
      {
        title: 'Continue the conversation',
        detail: 'Ask follow-up questions, translate passages, or switch to summary and table extraction.',
      },
    ],
    faqs: [
      {
        q: 'Are my chat conversations saved on a database?',
        a: 'No. Conversations live solely in your active browser session and disappear as soon as you reset or close the tab.',
      },
    ],
    relatedSlugs: ['pdf-summarizer', 'pdf-to-word', 'extract-pages', 'split-pdf'],
  },
];

export const TOOL_BY_SLUG: Record<string, PdfToolDefinition> = Object.fromEntries(
  PDF_TOOLS.map((tool) => [tool.slug, tool])
);

export function getToolBySlug(slug: string): PdfToolDefinition | undefined {
  return TOOL_BY_SLUG[slug];
}

export function getToolsByCategory(category: ToolCategory): PdfToolDefinition[] {
  return PDF_TOOLS.filter((tool) => tool.category === category);
}

export function getPopularTools(): PdfToolDefinition[] {
  return PDF_TOOLS.filter((tool) => tool.popular);
}

export function getRelatedTools(tool: PdfToolDefinition): PdfToolDefinition[] {
  return tool.relatedSlugs
    .map((slug) => TOOL_BY_SLUG[slug])
    .filter((t): t is PdfToolDefinition => Boolean(t));
}
