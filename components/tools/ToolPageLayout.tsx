import React from 'react';
import Link from 'next/link';
import { ChevronRight, HardDrive, Info, Sparkles } from 'lucide-react';
import {
  CATEGORY_META,
  getRelatedTools,
  type PdfToolDefinition,
} from '@/lib/tools-registry';
import { ToolCard } from '@/components/ToolCard';

export function ToolPageLayout({
  tool,
  children,
}: {
  tool: PdfToolDefinition;
  children: React.ReactNode;
}) {
  const category = CATEGORY_META[tool.category];
  const related = getRelatedTools(tool);
  const siteUrl =
    process.env.APP_URL && process.env.APP_URL !== 'MY_APP_URL'
      ? process.env.APP_URL
      : 'https://pdfnova.pages.dev';

  const breadcrumbLd = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: `${siteUrl}/` },
      {
        '@type': 'ListItem',
        position: 2,
        name: category.label,
        item: `${siteUrl}/tools?category=${tool.category}`,
      },
      { '@type': 'ListItem', position: 3, name: tool.title, item: `${siteUrl}/${tool.slug}` },
    ],
  };

  const howToLd = {
    '@context': 'https://schema.org',
    '@type': 'HowTo',
    name: tool.h1,
    description: tool.seoDescription,
    step: tool.howToSteps.map((step, idx) => ({
      '@type': 'HowToStep',
      position: idx + 1,
      name: step.title,
      text: step.detail,
    })),
  };

  const faqLd = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: tool.faqs.map((item) => ({
      '@type': 'Question',
      name: item.q,
      acceptedAnswer: {
        '@type': 'Answer',
        text: item.a,
      },
    })),
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify([breadcrumbLd, howToLd, faqLd]).replace(/</g, '\\u003c'),
        }}
      />

      {/* Breadcrumbs */}
      <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs text-zinc-500 dark:text-zinc-400">
        <Link href="/" className="hover:text-zinc-900 dark:hover:text-zinc-100 transition-colors">
          Home
        </Link>
        <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
        <Link
          href={`/tools?category=${tool.category}`}
          className="hover:text-zinc-900 dark:hover:text-zinc-100 transition-colors"
        >
          {category.label}
        </Link>
        <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
        <span className="text-zinc-900 dark:text-zinc-100 font-medium">{tool.title}</span>
      </nav>

      {/* Tool Heading */}
      <div className="mt-5 max-w-3xl">
        <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
          {tool.h1}
        </h1>
        <p className="mt-3 text-base leading-relaxed text-zinc-600 dark:text-zinc-400">
          {tool.subtitle}
        </p>

        {/* Transparent Processing Disclosure */}
        <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-zinc-500 dark:text-zinc-400">
          {tool.processingMode === 'local' ? (
            <span className="inline-flex items-center gap-1.5">
              <HardDrive className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
              Processed locally in your browser &middot; Files never leave your device
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5">
              <Sparkles className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
              Text extracted locally &middot; Sent on demand to AI endpoint without permanent storage
            </span>
          )}
        </div>
      </div>

      {/* Honest Technical Limitations Notice where relevant */}
      {tool.limitationsNote && (
        <div className="mt-6 flex items-start gap-3 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/60 px-4 py-3.5 text-xs sm:text-sm text-zinc-600 dark:text-zinc-400">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
          <p>{tool.limitationsNote}</p>
        </div>
      )}

      {/* Interactive Tool Surface */}
      <div className="mt-8 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/70 p-5 sm:p-8">
        {children}
      </div>

      {/* How It Works */}
      <section className="mt-14 border-t border-zinc-200 dark:border-zinc-800 pt-10">
        <h2 className="text-xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
          How to use {tool.title}
        </h2>
        <ol className="mt-6 grid grid-cols-1 gap-6 md:grid-cols-3">
          {tool.howToSteps.map((step, index) => (
            <li key={step.title} className="space-y-2">
              <p className="font-mono text-xs font-medium text-indigo-600 dark:text-indigo-400 tabular-nums">
                0{index + 1}
              </p>
              <h3 className="text-base font-semibold text-zinc-950 dark:text-zinc-50">
                {step.title}
              </h3>
              <p className="text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
                {step.detail}
              </p>
            </li>
          ))}
        </ol>
      </section>

      {/* Frequently Asked Questions */}
      {tool.faqs.length > 0 && (
        <section className="mt-14 border-t border-zinc-200 dark:border-zinc-800 pt-10">
          <h2 className="text-xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
            Frequently asked questions
          </h2>
          <dl className="mt-6 divide-y divide-zinc-200 dark:divide-zinc-800">
            {tool.faqs.map((faq) => (
              <div key={faq.q} className="py-5 first:pt-0">
                <dt className="text-sm sm:text-base font-semibold text-zinc-950 dark:text-zinc-50">
                  {faq.q}
                </dt>
                <dd className="mt-2 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
                  {faq.a}
                </dd>
              </div>
            ))}
          </dl>
        </section>
      )}

      {/* Related Tools Internal Linking */}
      <section className="mt-14 border-t border-zinc-200 dark:border-zinc-800 pt-10">
        <div className="flex items-center justify-between gap-4">
          <h2 className="text-xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
            Related PDF tools
          </h2>
          <Link
            href="/tools"
            className="text-sm font-medium text-indigo-600 dark:text-indigo-400 hover:underline"
          >
            View all tools
          </Link>
        </div>
        <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {related.map((rel) => (
            <ToolCard key={rel.slug} tool={rel} />
          ))}
        </div>
      </section>
    </div>
  );
}
