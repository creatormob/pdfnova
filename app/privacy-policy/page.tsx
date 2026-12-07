import React from 'react';
import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Privacy Policy | PDFNova',
  description:
    'Read how PDFNova handles your documents: local browser execution for core PDF tools, zero permanent storage, and explicit disclosures for optional AI tools.',
  alternates: { canonical: '/privacy-policy' },
};

export default function PrivacyPolicyPage() {
  return (
    <article className="mx-auto max-w-4xl px-4 py-14 sm:px-6 lg:px-8 space-y-8">
      <header>
        <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
          Privacy Policy
        </h1>
        <p className="mt-2 text-sm text-zinc-500 dark:text-zinc-400">
          Last updated: December 2026
        </p>
      </header>

      <div className="space-y-6 text-sm sm:text-base leading-relaxed text-zinc-700 dark:text-zinc-300 border-t border-zinc-200 dark:border-zinc-800 pt-8">
        <section>
          <h2 className="text-lg font-bold text-zinc-950 dark:text-zinc-50">
            1. Core PDF tools run locally in your browser
          </h2>
          <p className="mt-2">
            All 23 core PDF tools—including Merge, Split, Remove Pages, Extract Pages, Reorder,
            Rotate, Organize, PDF to JPG/PNG, JPG/PNG to PDF, Word to PDF, PDF to Word, Compress,
            Optimize, Watermark, Page Numbers, Edit, Protect, and Unlock—execute locally inside your
            web browser. Your document bytes are never uploaded to PDFNova servers for these tools.
          </p>
        </section>

        <section>
          <h2 className="text-lg font-bold text-zinc-950 dark:text-zinc-50">
            2. Optional AI Document Tools
          </h2>
          <p className="mt-2">
            When you explicitly submit a request inside AI Document Tools (AI PDF Summarizer, Chat
            with PDF, Key Points, Translate, or Extract Tables), text extracted locally from your
            PDF is sent over HTTPS to our server API route and forwarded to the configured Gemini AI
            model solely to generate your requested output. PDFNova does not permanently store your
            uploaded files, extracted text, or AI prompts in any database, and does not log document
            contents.
          </p>
        </section>

        <section>
          <h2 className="text-lg font-bold text-zinc-950 dark:text-zinc-50">
            3. File deletion &amp; memory clearing
          </h2>
          <p className="mt-2">
            Every PDF workspace includes a Reset / Start Over button that revokes temporary browser
            object URLs and releases file buffers from memory immediately. Closing or refreshing the
            browser tab also clears all active document data.
          </p>
        </section>

        <section>
          <h2 className="text-lg font-bold text-zinc-950 dark:text-zinc-50">
            4. Local browser preferences
          </h2>
          <p className="mt-2">
            PDFNova stores only minimal non-sensitive UI preferences in browser{' '}
            <code className="font-mono text-xs">localStorage</code>: your light/dark theme selection
            and the slugs of your recently used tools. No file names or document contents are ever
            written to local storage.
          </p>
        </section>
      </div>
    </article>
  );
}
