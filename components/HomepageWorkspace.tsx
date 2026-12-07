'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowRight,
  Clock,
  FileUp,
  FolderOpen,
  HardDrive,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  CATEGORY_META,
  PDF_TOOLS,
  TOOL_BY_SLUG,
  type PdfToolDefinition,
  type ToolCategory,
} from '@/lib/tools-registry';
import { formatFileSize } from '@/lib/pdf-helpers';
import { setHandoffFiles } from '@/lib/file-handoff';
import { getRecentToolSlugs } from '@/lib/recent-tools';
import { ToolCard } from './ToolCard';
import { ToolIcon } from './ToolIcon';

type CategoryFilter = 'all' | ToolCategory;

const CATEGORY_TABS: { id: CategoryFilter; label: string }[] = [
  { id: 'all', label: 'All Tools' },
  { id: 'organize', label: 'Organize' },
  { id: 'convert', label: 'Convert' },
  { id: 'optimize', label: 'Optimize' },
  { id: 'edit', label: 'Edit & Security' },
  { id: 'ai', label: 'AI Tools' },
];

function detectSuggestedSlugs(files: File[]): string[] {
  if (files.length === 0) return [];
  const exts = files.map((f) => f.name.toLowerCase());
  const allPdf = exts.every((n) => n.endsWith('.pdf'));
  const allJpg = exts.every((n) => n.endsWith('.jpg') || n.endsWith('.jpeg'));
  const allPng = exts.every((n) => n.endsWith('.png'));
  const allDocx = exts.every((n) => n.endsWith('.docx'));

  if (allDocx) return ['word-to-pdf'];
  if (allJpg) return ['jpg-to-pdf'];
  if (allPng) return ['png-to-pdf'];
  if (allPdf && files.length > 1) {
    return ['merge-pdf', 'organize-pdf'];
  }
  if (allPdf) {
    return [
      'compress-pdf',
      'split-pdf',
      'pdf-to-word',
      'pdf-to-jpg',
      'edit-pdf',
      'add-watermark',
      'protect-pdf',
      'pdf-summarizer',
    ];
  }
  return ['merge-pdf', 'jpg-to-pdf', 'png-to-pdf', 'word-to-pdf'];
}

export function HomepageWorkspace() {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<CategoryFilter>('all');
  const [isDragging, setIsDragging] = useState(false);
  const [stagedFiles, setStagedFiles] = useState<File[]>([]);
  const [recentSlugs, setRecentSlugs] = useState<string[]>([]);

  useEffect(() => {
    const id = window.requestAnimationFrame(() => {
      setRecentSlugs(getRecentToolSlugs());
    });
    return () => window.cancelAnimationFrame(id);
  }, []);

  const recentTools = useMemo(() => {
    return recentSlugs
      .map((slug) => TOOL_BY_SLUG[slug])
      .filter((t): t is PdfToolDefinition => Boolean(t));
  }, [recentSlugs]);

  const popularTools = useMemo(() => PDF_TOOLS.filter((t) => t.popular), []);

  const filteredTools = useMemo(() => {
    const q = query.trim().toLowerCase();
    return PDF_TOOLS.filter((tool) => {
      const matchesCat = category === 'all' || tool.category === category;
      if (!matchesCat) return false;
      if (!q) return true;
      return (
        tool.title.toLowerCase().includes(q) ||
        tool.shortDescription.toLowerCase().includes(q) ||
        tool.slug.toLowerCase().includes(q) ||
        CATEGORY_META[tool.category].label.toLowerCase().includes(q)
      );
    });
  }, [query, category]);

  const suggestedTools = useMemo(() => {
    return detectSuggestedSlugs(stagedFiles)
      .map((slug) => TOOL_BY_SLUG[slug])
      .filter((t): t is PdfToolDefinition => Boolean(t));
  }, [stagedFiles]);

  const handleFilesSelected = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setStagedFiles(Array.from(fileList));
  };

  const launchToolWithFiles = (slug: string) => {
    if (stagedFiles.length > 0) {
      setHandoffFiles(stagedFiles);
    }
    router.push(`/${slug}`);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    handleFilesSelected(e.dataTransfer.files);
  };

  return (
    <div>
      {/* Hero Section */}
      <section className="border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950">
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 sm:py-16 lg:px-8 lg:py-20">
          <div className="mx-auto max-w-3xl text-center">
            <h1 className="text-[clamp(2.25rem,4vw,3.35rem)] font-bold tracking-tight text-zinc-950 dark:text-zinc-50 leading-[1.1]">
              Your Complete PDF Workspace.
            </h1>
            <p className="mt-4 text-base sm:text-lg leading-relaxed text-zinc-600 dark:text-zinc-400">
              Convert, compress, merge, edit and manage documents online. Fast, simple and secure.
            </p>
          </div>

          {/* Interactive Drag-and-Drop Quick Launcher */}
          <div className="mx-auto mt-10 max-w-3xl">
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
              className={`rounded-xl border-2 border-dashed p-8 sm:p-10 text-center transition-colors duration-150 ${
                isDragging
                  ? 'border-indigo-600 bg-indigo-50/60 dark:bg-indigo-950/30'
                  : 'border-zinc-300 dark:border-zinc-700 bg-[#FAFAFB] dark:bg-zinc-900/50 hover:border-zinc-400 dark:hover:border-zinc-600'
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept=".pdf,.jpg,.jpeg,.png,.docx"
                onChange={(e) => handleFilesSelected(e.target.files)}
                aria-label="Choose PDF, image, or Word files"
                className="sr-only"
              />

              {stagedFiles.length === 0 ? (
                <div className="flex flex-col items-center">
                  <span className="flex h-12 w-12 items-center justify-center rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-indigo-600 dark:text-indigo-400">
                    <FileUp className="h-6 w-6" strokeWidth={1.75} aria-hidden="true" />
                  </span>
                  <p className="mt-4 text-base font-medium text-zinc-950 dark:text-zinc-50">
                    Drop PDF, JPG, PNG, or Word files here to get started
                  </p>
                  <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
                    Core tools process files locally in your browser &middot; Up to 50 MB per file
                  </p>
                  <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-indigo-700 transition-colors duration-150 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-zinc-950"
                    >
                      <FolderOpen className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                      Browse Files
                    </button>
                    <Link
                      href="/merge-pdf"
                      className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-4 py-2.5 text-sm font-medium text-zinc-800 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800 transition-colors duration-150 whitespace-nowrap"
                    >
                      Open Merge PDF
                    </Link>
                  </div>
                </div>
              ) : (
                <div className="text-left">
                  <div className="flex items-center justify-between gap-4 border-b border-zinc-200 dark:border-zinc-800 pb-4">
                    <div>
                      <p className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">
                        {stagedFiles.length} file{stagedFiles.length === 1 ? '' : 's'} ready
                      </p>
                      <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400 font-mono tabular-nums truncate max-w-md">
                        {stagedFiles.map((f) => `${f.name} (${formatFileSize(f.size)})`).join(', ')}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setStagedFiles([])}
                      aria-label="Clear selected files"
                      className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 px-3 py-1.5 text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                      Clear
                    </button>
                  </div>

                  <p className="mt-4 text-xs font-medium text-zinc-600 dark:text-zinc-400">
                    Choose an action to open with your file already loaded:
                  </p>

                  <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
                    {suggestedTools.map((tool) => (
                      <button
                        key={tool.slug}
                        type="button"
                        onClick={() => launchToolWithFiles(tool.slug)}
                        className="flex items-center gap-2.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-2.5 text-left text-sm font-medium text-zinc-900 dark:text-zinc-100 hover:border-indigo-500 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors"
                      >
                        <ToolIcon name={tool.icon} className="h-4 w-4 shrink-0 text-indigo-600 dark:text-indigo-400" />
                        <span className="truncate">{tool.shortTitle}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Popular Tools Quick Strip */}
          <div className="mx-auto mt-8 max-w-5xl">
            <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-sm">
              <span className="text-zinc-500 dark:text-zinc-400">Popular:</span>
              {popularTools.slice(0, 6).map((tool) => (
                <Link
                  key={tool.slug}
                  href={`/${tool.slug}`}
                  className="font-medium text-zinc-700 dark:text-zinc-300 hover:text-indigo-600 dark:hover:text-indigo-400 underline-offset-4 hover:underline transition-colors whitespace-nowrap"
                >
                  {tool.shortTitle}
                </Link>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Recently Used Tools (if present) */}
      {recentTools.length > 0 && (
        <section className="mx-auto max-w-7xl px-4 pt-12 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-2">
              <Clock className="h-4 w-4 text-zinc-500 dark:text-zinc-400" strokeWidth={1.75} aria-hidden="true" />
              <h2 className="text-base font-semibold text-zinc-950 dark:text-zinc-50">
                Recently Used Tools
              </h2>
            </div>
          </div>
          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {recentTools.slice(0, 3).map((tool) => (
              <Link
                key={tool.slug}
                href={`/${tool.slug}`}
                className="flex items-center justify-between gap-3 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/70 px-4 py-3.5 hover:border-indigo-500/70 transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 text-indigo-600 dark:text-indigo-400">
                    <ToolIcon name={tool.icon} className="h-4 w-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-zinc-950 dark:text-zinc-50 truncate">
                      {tool.title}
                    </p>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                      {tool.shortDescription}
                    </p>
                  </div>
                </div>
                <ArrowRight className="h-4 w-4 shrink-0 text-zinc-400" aria-hidden="true" />
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Main Tool Directory: Search + Category Filter + Cards */}
      <section id="tools" className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
              All PDF Tools
            </h2>
            <p className="mt-1.5 text-sm sm:text-base text-zinc-600 dark:text-zinc-400">
              Select a tool to organize, convert, compress, edit, protect, or analyze your documents.
            </p>
          </div>

          {/* Search Input */}
          <div className="relative w-full lg:w-80">
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400"
              strokeWidth={1.75}
              aria-hidden="true"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search tools (e.g. merge, compress)..."
              aria-label="Search PDF tools"
              className="w-full rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 py-2.5 pl-10 pr-4 text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>
        </div>

        {/* Category Segmented Tabs */}
        <div
          role="tablist"
          aria-label="Filter PDF tools by category"
          className="mt-6 flex items-center gap-1.5 overflow-x-auto pb-1"
        >
          {CATEGORY_TABS.map((tab) => {
            const active = category === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setCategory(tab.id)}
                className={`rounded-lg px-3.5 py-2 text-sm font-medium whitespace-nowrap shrink-0 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 ${
                  active
                    ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-950'
                    : 'bg-white dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300 border border-zinc-200 dark:border-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Tool Grid */}
        {filteredTools.length === 0 ? (
          <div className="mt-8 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 p-10 text-center">
            <p className="text-base font-medium text-zinc-950 dark:text-zinc-50">
              No PDF tools match &ldquo;{query}&rdquo;
            </p>
            <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
              Try searching for merge, split, compress, word, jpg, watermark, or summarize.
            </p>
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setCategory('all');
              }}
              className="mt-4 inline-flex items-center justify-center rounded-lg border border-zinc-300 dark:border-zinc-700 px-4 py-2 text-sm font-medium text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800"
            >
              Reset Filters
            </button>
          </div>
        ) : (
          <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {filteredTools.map((tool) => (
              <ToolCard key={tool.slug} tool={tool} />
            ))}
          </div>
        )}
      </section>

      {/* Dedicated AI Workspace Banner */}
      <section className="border-y border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/40">
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
          <div className="flex flex-col gap-8 lg:flex-row lg:items-center lg:justify-between">
            <div className="max-w-2xl">
              <p className="text-xs font-medium text-indigo-600 dark:text-indigo-400">
                Optional AI Workspace
              </p>
              <h2 className="mt-2 text-2xl sm:text-3xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
                Summarize, translate, and query lengthy PDFs.
              </h2>
              <p className="mt-3 text-sm sm:text-base leading-relaxed text-zinc-600 dark:text-zinc-400">
                Need insights from contracts, research papers, or reports? Use our dedicated AI
                workspace to generate summaries, chat with your document, extract key points, or
                export tables to CSV. Core PDF tools remain 100% functional without any AI setup.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <Link
                href="/ai-tools"
                className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-indigo-700 transition-colors whitespace-nowrap"
              >
                <Sparkles className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                Open AI Workspace
              </Link>
              <Link
                href="/chat-with-pdf"
                className="inline-flex items-center gap-2 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-4 py-2.5 text-sm font-medium text-zinc-800 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800 transition-colors whitespace-nowrap"
              >
                Chat with PDF
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Privacy & Architecture Clarity Section */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="max-w-2xl">
          <h2 className="text-2xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
            Built for privacy and transparent processing
          </h2>
          <p className="mt-2 text-sm sm:text-base text-zinc-600 dark:text-zinc-400">
            You should always know where your documents are processed. PDFNova separates local
            browser PDF tools from optional cloud AI features.
          </p>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-8 md:grid-cols-3 border-t border-zinc-200 dark:border-zinc-800 pt-8">
          <div>
            <HardDrive
              className="h-5 w-5 text-indigo-600 dark:text-indigo-400"
              strokeWidth={1.75}
              aria-hidden="true"
            />
            <h3 className="mt-4 text-base font-semibold text-zinc-950 dark:text-zinc-50">
              Local browser execution
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
              All 23 core PDF tools—merging, splitting, compressing, converting, editing, and
              password encryption—execute directly in your browser using open-source PDF engines.
            </p>
          </div>

          <div>
            <Trash2
              className="h-5 w-5 text-indigo-600 dark:text-indigo-400"
              strokeWidth={1.75}
              aria-hidden="true"
            />
            <h3 className="mt-4 text-base font-semibold text-zinc-950 dark:text-zinc-50">
              Zero permanent document storage
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
              Files stay in temporary session memory only while you work. Clicking Reset or closing
              the tab immediately releases file data and object URLs from memory.
            </p>
          </div>

          <div>
            <ShieldCheck
              className="h-5 w-5 text-indigo-600 dark:text-indigo-400"
              strokeWidth={1.75}
              aria-hidden="true"
            />
            <h3 className="mt-4 text-base font-semibold text-zinc-950 dark:text-zinc-50">
              Explicit cloud disclosure
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
              Only the optional AI Document Tools transmit extracted text to the server API when you
              explicitly click an AI action. Document contents are never stored or logged.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
