import React from 'react';
import Link from 'next/link';
import { FileStack, Github, Globe, Mail } from 'lucide-react';

const POPULAR_LINKS = [
  { href: '/merge-pdf', label: 'Merge PDF' },
  { href: '/split-pdf', label: 'Split PDF' },
  { href: '/compress-pdf', label: 'Compress PDF' },
  { href: '/pdf-to-word', label: 'PDF to Word' },
  { href: '/word-to-pdf', label: 'Word to PDF' },
  { href: '/pdf-to-jpg', label: 'PDF to JPG' },
];

const MORE_TOOL_LINKS = [
  { href: '/jpg-to-pdf', label: 'JPG to PDF' },
  { href: '/rotate-pdf', label: 'Rotate PDF' },
  { href: '/edit-pdf', label: 'Edit PDF' },
  { href: '/add-watermark', label: 'Add Watermark' },
  { href: '/protect-pdf', label: 'Protect PDF' },
  { href: '/tools', label: 'All PDF Tools' },
];

const AI_AND_PRODUCT_LINKS = [
  { href: '/ai-tools', label: 'AI Workspace' },
  { href: '/pdf-summarizer', label: 'AI PDF Summarizer' },
  { href: '/chat-with-pdf', label: 'Chat with PDF' },
  { href: '/pricing', label: 'Pricing' },
  { href: '/about', label: 'About PDFNova' },
  { href: '/contact', label: 'Contact' },
];

const LEGAL_LINKS = [
  { href: '/privacy-policy', label: 'Privacy Policy' },
  { href: '/terms-of-service', label: 'Terms of Service' },
  { href: '/cookie-policy', label: 'Cookie Policy' },
  { href: '/sitemap.xml', label: 'XML Sitemap' },
];

export function SiteFooter() {
  return (
    <footer className="border-t border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950">
      <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-10 md:grid-cols-2 lg:grid-cols-5">
          {/* Brand Column */}
          <div className="lg:col-span-2 space-y-4">
            <Link
              href="/"
              className="inline-flex items-center gap-2.5 text-lg font-semibold tracking-tight text-zinc-950 dark:text-zinc-50"
            >
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-white">
                <FileStack className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
              </span>
              <span className="font-[family-name:var(--font-display)]">PDFNova</span>
            </Link>
            <p className="max-w-sm text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
              Everything you need to work with PDFs. Core document tools execute locally in your
              browser so your files stay private on your device.
            </p>
            <div className="flex items-center gap-3 pt-1">
              <a
                href="https://github.com"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="PDFNova on GitHub"
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-white hover:border-zinc-300 dark:hover:border-zinc-700 transition-colors"
              >
                <Github className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              </a>
              <Link
                href="/about"
                aria-label="Global web platform"
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-white hover:border-zinc-300 dark:hover:border-zinc-700 transition-colors"
              >
                <Globe className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              </Link>
              <Link
                href="/contact"
                aria-label="Contact PDFNova"
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-white hover:border-zinc-300 dark:hover:border-zinc-700 transition-colors"
              >
                <Mail className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              </Link>
            </div>
          </div>

          {/* Popular Tools */}
          <div>
            <h2 className="text-sm font-semibold text-zinc-950 dark:text-zinc-100">
              Popular Tools
            </h2>
            <ul className="mt-4 space-y-2.5">
              {POPULAR_LINKS.map((item) => (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    className="text-sm text-zinc-600 dark:text-zinc-400 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors"
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* More Tools */}
          <div>
            <h2 className="text-sm font-semibold text-zinc-950 dark:text-zinc-100">
              Edit &amp; Organize
            </h2>
            <ul className="mt-4 space-y-2.5">
              {MORE_TOOL_LINKS.map((item) => (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    className="text-sm text-zinc-600 dark:text-zinc-400 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors"
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Product & Legal */}
          <div>
            <h2 className="text-sm font-semibold text-zinc-950 dark:text-zinc-100">
              Product &amp; Legal
            </h2>
            <ul className="mt-4 space-y-2.5">
              {AI_AND_PRODUCT_LINKS.map((item) => (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    className="text-sm text-zinc-600 dark:text-zinc-400 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors"
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="mt-12 flex flex-col gap-4 border-t border-zinc-200 dark:border-zinc-800 pt-8 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            &copy; {new Date().getFullYear()} PDFNova. Browser-first document workspace.
          </p>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
            {LEGAL_LINKS.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="text-xs text-zinc-500 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-100 transition-colors"
              >
                {item.label}
              </Link>
            ))}
          </div>
        </div>
      </div>
    </footer>
  );
}
