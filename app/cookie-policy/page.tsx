import React from 'react';
import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Cookie Policy | PDFNova',
  description:
    'Details on minimal browser storage used by PDFNova for theme preferences and recently used tools with zero third-party ad tracking cookies.',
  alternates: { canonical: '/cookie-policy' },
};

export default function CookiePolicyPage() {
  return (
    <article className="mx-auto max-w-4xl px-4 py-14 sm:px-6 lg:px-8 space-y-8">
      <header>
        <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
          Cookie Policy
        </h1>
        <p className="mt-2 text-sm text-zinc-500 dark:text-zinc-400">
          Last updated: December 2026
        </p>
      </header>

      <div className="space-y-6 text-sm sm:text-base leading-relaxed text-zinc-700 dark:text-zinc-300 border-t border-zinc-200 dark:border-zinc-800 pt-8">
        <section>
          <h2 className="text-lg font-bold text-zinc-950 dark:text-zinc-50">
            No third-party advertising cookies
          </h2>
          <p className="mt-2">
            PDFNova does not embed third-party ad networks, behavioral tracking pixels, or cross-site
            marketing cookies.
          </p>
        </section>

        <section>
          <h2 className="text-lg font-bold text-zinc-950 dark:text-zinc-50">
            Essential functional storage
          </h2>
          <p className="mt-2">
            To improve usability, PDFNova stores two strictly functional keys inside your
            browser&apos;s <code className="font-mono text-xs">localStorage</code>:
          </p>
          <ul className="mt-3 list-disc pl-6 space-y-1.5">
            <li>
              <code className="font-mono text-xs">pdfnova_theme_v1</code> — remembers your light or
              dark color mode choice.
            </li>
            <li>
              <code className="font-mono text-xs">pdfnova_recent_tools_v1</code> — remembers the
              last few tool pages you visited so they appear in your Recently Used section.
            </li>
          </ul>
          <p className="mt-3">
            You can clear these values at any time through your browser site settings.
          </p>
        </section>
      </div>
    </article>
  );
}
