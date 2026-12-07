import React from 'react';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { CATEGORY_META, type PdfToolDefinition } from '@/lib/tools-registry';
import { ToolIcon } from './ToolIcon';

export function ToolCard({ tool }: { tool: PdfToolDefinition }) {
  const categoryLabel = CATEGORY_META[tool.category].label;
  const modeLabel = tool.processingMode === 'local' ? 'Local in browser' : 'Optional AI';

  return (
    <Link
      href={`/${tool.slug}`}
      className="group flex flex-col justify-between rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/70 p-5 transition-colors duration-150 hover:border-indigo-500/70 dark:hover:border-indigo-500/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
    >
      <div>
        <div className="flex items-start justify-between gap-3">
          <span className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 text-indigo-600 dark:text-indigo-400 transition-colors group-hover:border-indigo-200 dark:group-hover:border-indigo-900">
            <ToolIcon name={tool.icon} className="h-5 w-5" />
          </span>
          <ArrowRight
            className="h-4 w-4 text-zinc-400 dark:text-zinc-600 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-indigo-600 dark:group-hover:text-indigo-400"
            strokeWidth={1.75}
            aria-hidden="true"
          />
        </div>

        <h3 className="mt-4 text-base font-semibold tracking-tight text-zinc-950 dark:text-zinc-50">
          {tool.title}
        </h3>
        <p className="mt-1.5 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
          {tool.shortDescription}
        </p>
      </div>

      <div className="mt-4 flex items-center gap-2 pt-3 border-t border-zinc-100 dark:border-zinc-800/80 text-xs text-zinc-500 dark:text-zinc-400">
        <span>{categoryLabel}</span>
        <span aria-hidden="true">&middot;</span>
        <span>{modeLabel}</span>
      </div>
    </Link>
  );
}
