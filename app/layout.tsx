import type { Metadata } from 'next';
import './globals.css';
import { ThemeProvider } from '@/components/ThemeProvider';
import { SiteHeader } from '@/components/SiteHeader';
import { SiteFooter } from '@/components/SiteFooter';

const siteUrl = process.env.APP_URL && process.env.APP_URL !== 'MY_APP_URL'
  ? process.env.APP_URL
  : 'https://pdfnova.pages.dev';

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: 'PDFNova – Everything You Need to Work With PDFs',
    template: '%s',
  },
  description:
    'Convert, compress, merge, split, edit, protect, and summarize PDF documents online. Fast, browser-based document workspace built for privacy.',
  applicationName: 'PDFNova',
  alternates: {
    canonical: '/',
  },
  openGraph: {
    title: 'PDFNova – Everything You Need to Work With PDFs',
    description:
      'Convert, compress, merge, split, edit, protect, and summarize PDF documents online. Fast, browser-based document workspace built for privacy.',
    type: 'website',
    siteName: 'PDFNova',
    url: '/',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'PDFNova – Everything You Need to Work With PDFs',
    description:
      'Convert, compress, merge, split, edit, protect, and summarize PDF documents online. Fast, browser-based document workspace.',
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'WebApplication',
    name: 'PDFNova',
    applicationCategory: 'BusinessApplication',
    operatingSystem: 'All',
    description:
      'Everything you need to work with PDFs. Merge, split, compress, convert, edit, protect, and analyze PDF documents directly in your browser.',
    offers: {
      '@type': 'Offer',
      price: '0',
      priceCurrency: 'USD',
    },
  };

  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500&family=Plus+Jakarta+Sans:wght@500;600;700&display=swap"
        />
      </head>
      <body
        suppressHydrationWarning
        className="min-h-screen flex flex-col bg-[#FAFAFB] dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 selection:bg-indigo-600/20 selection:text-indigo-900 dark:selection:text-indigo-200"
      >
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c'),
          }}
        />
        <ThemeProvider>
          <SiteHeader />
          <main className="flex-1">{children}</main>
          <SiteFooter />
        </ThemeProvider>
      </body>
    </html>
  );
}
