# PDFNova — Everything You Need to Work With PDFs

PDFNova is a global, browser-first PDF productivity platform built with zero initial infrastructure expenditure. All **23 core PDF tools** execute locally in the browser using open-source engines (`pdf-lib`, `pdfjs-dist`, `jszip`, `mammoth`, `docx`), while optional **AI Document Tools** run through a rate-limited server API route.

## Features

### 23 Local Browser-Based PDF Tools
- **Organize**: Merge PDF, Split PDF, Remove Pages, Extract Pages, Reorder Pages, Rotate PDF, Organize PDF
- **Convert**: PDF to JPG, PDF to PNG, JPG to PDF, PNG to PDF, Word (`.docx`) to PDF, PDF to Word (`.docx`)
- **Optimize**: Compress PDF (lossless structural + DPI visual compression), Optimize PDF (metadata cleanup + object streams), Reduce PDF File Size
- **Edit & Security**: Add Watermark, Add Page Numbers, Add Text to PDF, Add Images to PDF, Edit PDF, Protect PDF (128-bit RC4 ISO 32000 encryption), Unlock PDF (authorized password decryption)

### Optional AI Document Workspace (`/ai-tools`, `/pdf-summarizer`, `/chat-with-pdf`)
- AI PDF Summarizer (Brief, Executive, Detailed)
- Chat with PDF (multi-turn Q&A with page citations)
- Extract Important Points & Action Items
- Translate Document Text
- Extract Tables with 1-click CSV export

> Core PDF tools work 100% locally with zero API keys required. If `GEMINI_API_KEY` is not set on the server, the AI workspace clearly notifies the user while keeping local text extraction and all 23 core PDF tools fully operational.

---

## Local Development

```bash
npm install
cp .env.example .env.local
npm run dev
```

Open `http://localhost:3000`.

### Running Tests & Production Build

```bash
# Run core PDF engine and helper unit tests
npx tsx --test lib/pdf-engine.test.ts

# Lint & compile production bundle
npm run lint
npm run build
npm run start
```

---

## Environment Variables

See `.env.example`:

- `GEMINI_API_KEY` *(optional)* — Server-only Gemini API key enabling `/api/ai/document`. Never prefix with `NEXT_PUBLIC_`.
- `APP_URL` *(optional)* — Public deployment URL (e.g., `https://pdfnova.pages.dev`) used for canonical tags, `robots.txt`, and `sitemap.xml`.

---

## Free Deployment Guide (GitHub + Cloudflare Pages / Workers)

### 1. Push to GitHub
```bash
git init
git add .
git commit -m "Initial PDFNova release"
git branch -M main
git remote add origin https://github.com/<your-username>/pdfnova.git
git push -u origin main
```

### 2. Deploy to Cloudflare Pages (Free `*.pages.dev` Subdomain)
PDFNova uses Next.js App Router:
- **Static + Edge Pages + AI Route via OpenNext / Cloudflare**:
  1. Log in to [Cloudflare Dashboard](https://dash.cloudflare.com/) -> **Workers & Pages** -> **Create application** -> **Pages** -> **Connect to Git**.
  2. Select your `pdfnova` GitHub repository.
  3. Set build command: `npx @cloudflare/next-on-pages` (or `npm run build` with `@opennextjs/cloudflare` adapter for full App Router API route support).
  4. Set environment variables in Cloudflare Pages **Settings -> Environment variables**:
     - `APP_URL`: `https://<your-project>.pages.dev`
     - `GEMINI_API_KEY` *(optional, stored as Encrypted Secret)*: enables the AI Document Workspace.
  5. Deploy to your free `https://<your-project>.pages.dev` URL (no purchased domain required).

### Hosting Constraints & Architecture Notes
- **Why PDF tools run in the browser**: Cloudflare Workers have strict CPU time and memory ceilings (128 MB RAM, 10ms–50ms CPU on the free tier) that are unsuitable for heavy raster PDF rendering or large file manipulation. By executing all 23 PDF operations locally in the user's browser (with the `pdf.worker.min.mjs` web worker served as a static asset from `/public`), PDFNova scales to global traffic at near-zero server compute cost while maximizing user privacy.
- **When to add a dedicated backend later**: Future Pro/Business workloads such as server-side OCR on scanned PDFs, LibreOffice-fidelity DOCX-to-PDF rendering, or 1 GB batch API queues should run on dedicated container workers (e.g., Fly.io, Railway, or Cloud Run) rather than Cloudflare Workers.
