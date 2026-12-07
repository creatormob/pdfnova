import React, { Suspense } from 'react';
import type { Metadata } from 'next';
import { ToolsDirectoryClient } from '@/components/ToolsDirectoryClient';

export const metadata: Metadata = {
  title: 'All PDF Tools – Organize, Convert, Compress & Edit | PDFNova',
  description:
    'Browse all 25 PDFNova browser-based PDF and AI document tools. Merge, split, compress, convert to Word or JPG, add watermarks, protect, and summarize PDFs.',
  alternates: { canonical: '/tools' },
};

export default function AllToolsPage() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
      <div className="max-w-3xl">
        <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
          All PDF Tools
        </h1>
        <p className="mt-3 text-base text-zinc-600 dark:text-zinc-400">
          Every core PDF tool runs directly in your browser with no permanent file storage. Choose
          a category or search below.
        </p>
      </div>

      <div className="mt-8">
        <Suspense fallback={<div className="py-12 text-sm text-zinc-500">Loading tools...</div>}>
          <ToolsDirectoryClient />
        </Suspense>
      </div>
    </div>
  );
}
