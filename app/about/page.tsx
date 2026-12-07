import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = {
  title: 'About PDFNova – Browser-First Document Workspace',
  description:
    'Learn how PDFNova delivers fast, private, browser-based PDF tools and optional AI document workflows built on open-source web technology.',
  alternates: { canonical: '/about' },
};

export default function AboutPage() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-14 sm:px-6 lg:px-8">
      <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
        About PDFNova
      </h1>
      <p className="mt-4 text-base sm:text-lg leading-relaxed text-zinc-600 dark:text-zinc-400">
        PDFNova is a global document productivity platform built around a simple engineering
        principle: everyday PDF tasks should be fast, accessible from any device, and private by
        default.
      </p>

      <div className="mt-10 space-y-8 border-t border-zinc-200 dark:border-zinc-800 pt-8 text-sm sm:text-base leading-relaxed text-zinc-700 dark:text-zinc-300">
        <section>
          <h2 className="text-xl font-bold text-zinc-950 dark:text-zinc-50">
            Local-first document processing
          </h2>
          <p className="mt-2">
            Traditional online PDF websites require uploading sensitive contracts, tax forms,
            invoices, and personal IDs to remote servers just to rotate a page or merge two files.
            PDFNova runs all 23 core PDF tools directly inside your web browser using open-source
            libraries (PDF.js, pdf-lib, JSZip, Mammoth, and docx). Your files stay on your machine
            and complete without waiting on slow uploads.
          </p>
        </section>

        <section>
          <h2 className="text-xl font-bold text-zinc-950 dark:text-zinc-50">
            Transparent separation for optional AI features
          </h2>
          <p className="mt-2">
            When you choose to use our optional AI Document Workspace (Summarizer, Chat with PDF,
            Key Points, Translation, and Table Extraction), PDFNova extracts selectable text locally
            first and clearly discloses that only the extracted text is sent to our server AI route
            on demand. Core PDF tools never depend on AI APIs.
          </p>
        </section>

        <section>
          <h2 className="text-xl font-bold text-zinc-950 dark:text-zinc-50">
            Honest technical boundaries
          </h2>
          <p className="mt-2">
            We believe trustworthy software explains what it can and cannot do. Whenever a format
            conversion—such as PDF-to-Word layout reflow or scanned image-only PDFs without an OCR
            layer—has browser-side constraints, PDFNova states those limitations clearly upfront
            rather than generating broken files.
          </p>
        </section>

        <div className="pt-4">
          <Link
            href="/tools"
            className="inline-flex items-center justify-center rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-indigo-700 transition-colors"
          >
            Explore All PDF Tools
          </Link>
        </div>
      </div>
    </div>
  );
}
