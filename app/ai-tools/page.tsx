import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import { ToolWorkspaceLoader } from '@/components/tools/ToolWorkspaceLoader';

export const metadata: Metadata = {
  title: 'AI PDF Tools – Summarize, Chat, Translate & Extract Tables | PDFNova',
  description:
    'Optional AI document workspace for PDFs. Summarize lengthy reports, ask questions with page citations, extract key points, translate text, and export CSV tables.',
  alternates: { canonical: '/ai-tools' },
  openGraph: {
    title: 'AI PDF Tools – Summarize, Chat, Translate & Extract Tables | PDFNova',
    description:
      'Optional AI document workspace for PDFs. Summarize lengthy reports, chat with PDFs, translate text, and extract CSV tables.',
    url: '/ai-tools',
  },
};

export default function AiToolsPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
      <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs text-zinc-500 dark:text-zinc-400">
        <Link href="/" className="hover:text-zinc-900 dark:hover:text-zinc-100">
          Home
        </Link>
        <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
        <span className="text-zinc-900 dark:text-zinc-100 font-medium">AI Document Tools</span>
      </nav>

      <div className="mt-5 max-w-3xl">
        <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
          AI Document Workspace
        </h1>
        <p className="mt-3 text-base leading-relaxed text-zinc-600 dark:text-zinc-400">
          Analyze contracts, research papers, manuals, and reports in one unified workspace. Text is
          extracted locally in your browser first and sent on demand to our server AI endpoint
          without permanent storage.
        </p>
      </div>

      <div className="mt-8 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/70 p-5 sm:p-8">
        <ToolWorkspaceLoader category="ai" initialTab="summarize" slug="ai-tools" />
      </div>
    </div>
  );
}
