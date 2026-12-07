import React from 'react';
import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Terms of Service | PDFNova',
  description:
    'Terms governing the use of PDFNova browser-based PDF utilities and optional AI document analysis features.',
  alternates: { canonical: '/terms-of-service' },
};

export default function TermsOfServicePage() {
  return (
    <article className="mx-auto max-w-4xl px-4 py-14 sm:px-6 lg:px-8 space-y-8">
      <header>
        <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
          Terms of Service
        </h1>
        <p className="mt-2 text-sm text-zinc-500 dark:text-zinc-400">
          Last updated: December 2026
        </p>
      </header>

      <div className="space-y-6 text-sm sm:text-base leading-relaxed text-zinc-700 dark:text-zinc-300 border-t border-zinc-200 dark:border-zinc-800 pt-8">
        <section>
          <h2 className="text-lg font-bold text-zinc-950 dark:text-zinc-50">
            1. Acceptable use
          </h2>
          <p className="mt-2">
            You may use PDFNova to organize, convert, optimize, edit, protect, unlock, and analyze
            documents that you own or are legally authorized to process. You must not use the
            Unlock PDF feature to bypass security protections on documents you are not authorized to
            access.
          </p>
        </section>

        <section>
          <h2 className="text-lg font-bold text-zinc-950 dark:text-zinc-50">
            2. Document ownership &amp; verification
          </h2>
          <p className="mt-2">
            You retain full ownership and copyright of every document you process on PDFNova. Always
            inspect downloaded PDFs, Word documents, and images before submitting them for legal,
            financial, or regulatory purposes, and keep backups of original source files.
          </p>
        </section>

        <section>
          <h2 className="text-lg font-bold text-zinc-950 dark:text-zinc-50">
            3. Service availability &amp; limits
          </h2>
          <p className="mt-2">
            Free tier tools support files up to 50 MB per document subject to browser memory limits.
            Optional AI endpoints apply fair-use rate limiting to protect service reliability.
          </p>
        </section>
      </div>
    </article>
  );
}
