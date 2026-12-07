import React from 'react';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { getPopularTools } from '@/lib/tools-registry';

export default function NotFound() {
  const popular = getPopularTools().slice(0, 6);

  return (
    <div className="mx-auto max-w-3xl px-4 py-20 sm:px-6 text-center">
      <p className="font-mono text-sm font-medium text-indigo-600 dark:text-indigo-400">404</p>
      <h1 className="mt-2 text-3xl sm:text-4xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
        Page not found
      </h1>
      <p className="mt-3 text-base text-zinc-600 dark:text-zinc-400">
        The PDF tool or page you requested does not exist or may have moved.
      </p>

      <div className="mt-8 flex justify-center gap-3">
        <Link
          href="/"
          className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-indigo-700 transition-colors"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to Homepage
        </Link>
        <Link
          href="/tools"
          className="inline-flex items-center justify-center rounded-lg border border-zinc-300 dark:border-zinc-700 px-5 py-2.5 text-sm font-medium text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
        >
          Browse All Tools
        </Link>
      </div>

      <div className="mt-12 border-t border-zinc-200 dark:border-zinc-800 pt-8">
        <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Popular PDF Tools</p>
        <div className="mt-4 flex flex-wrap justify-center gap-3">
          {popular.map((tool) => (
            <Link
              key={tool.slug}
              href={`/${tool.slug}`}
              className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-3.5 py-2 text-sm font-medium text-zinc-800 dark:text-zinc-200 hover:border-indigo-500 transition-colors"
            >
              {tool.title}
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}
