import React from 'react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getToolBySlug, PDF_TOOLS } from '@/lib/tools-registry';
import { ToolPageLayout } from '@/components/tools/ToolPageLayout';
import { OrganizeToolsWorkspace } from '@/components/tools/OrganizeToolsWorkspace';
import { ConvertToolsWorkspace } from '@/components/tools/ConvertToolsWorkspace';
import { OptimizeToolsWorkspace } from '@/components/tools/OptimizeToolsWorkspace';
import { EditSecurityToolsWorkspace } from '@/components/tools/EditSecurityToolsWorkspace';
import { AiDocumentWorkspace } from '@/components/tools/AiDocumentWorkspace';

export const dynamicParams = false;

export function generateStaticParams() {
  return PDF_TOOLS.map((tool) => ({ slug: tool.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const tool = getToolBySlug(slug);
  if (!tool) {
    return { title: 'Tool Not Found | PDFNova' };
  }
  return {
    title: tool.seoTitle,
    description: tool.seoDescription,
    alternates: {
      canonical: `/${tool.slug}`,
    },
    openGraph: {
      title: tool.seoTitle,
      description: tool.seoDescription,
      url: `/${tool.slug}`,
      type: 'website',
      siteName: 'PDFNova',
    },
    twitter: {
      card: 'summary_large_image',
      title: tool.seoTitle,
      description: tool.seoDescription,
    },
  };
}

export default async function ToolSlugPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const tool = getToolBySlug(slug);
  if (!tool) {
    notFound();
  }

  return (
    <ToolPageLayout tool={tool}>
      {tool.category === 'organize' && <OrganizeToolsWorkspace slug={tool.slug} />}
      {tool.category === 'convert' && <ConvertToolsWorkspace slug={tool.slug} />}
      {tool.category === 'optimize' && <OptimizeToolsWorkspace slug={tool.slug} />}
      {tool.category === 'edit' && <EditSecurityToolsWorkspace slug={tool.slug} />}
      {tool.category === 'ai' && (
        <AiDocumentWorkspace
          slug={tool.slug}
          initialTab={tool.slug === 'chat-with-pdf' ? 'chat' : 'summarize'}
        />
      )}
    </ToolPageLayout>
  );
}
