'use client';

import React from 'react';
import dynamic from 'next/dynamic';
import type { ToolCategory } from '@/lib/tools-registry';

function WorkspaceLoadingSkeleton() {
  return (
    <div
      className="flex min-h-[240px] flex-col items-center justify-center rounded-xl border-2 border-dashed border-zinc-200 dark:border-zinc-800 bg-[#FAFAFB] dark:bg-zinc-950/40 p-8 text-center"
      aria-busy="true"
      aria-label="Loading PDF workspace"
    >
      <div className="h-10 w-10 animate-pulse rounded-lg bg-indigo-100 dark:bg-indigo-950/60" />
      <p className="mt-3 text-sm font-medium text-zinc-700 dark:text-zinc-300">
        Preparing browser PDF engine...
      </p>
      <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
        Local-first processing loads on demand for faster page loads.
      </p>
    </div>
  );
}

const OrganizeToolsWorkspace = dynamic(
  () => import('./OrganizeToolsWorkspace').then((m) => m.OrganizeToolsWorkspace),
  { ssr: false, loading: () => <WorkspaceLoadingSkeleton /> }
);

const ConvertToolsWorkspace = dynamic(
  () => import('./ConvertToolsWorkspace').then((m) => m.ConvertToolsWorkspace),
  { ssr: false, loading: () => <WorkspaceLoadingSkeleton /> }
);

const OptimizeToolsWorkspace = dynamic(
  () => import('./OptimizeToolsWorkspace').then((m) => m.OptimizeToolsWorkspace),
  { ssr: false, loading: () => <WorkspaceLoadingSkeleton /> }
);

const EditSecurityToolsWorkspace = dynamic(
  () => import('./EditSecurityToolsWorkspace').then((m) => m.EditSecurityToolsWorkspace),
  { ssr: false, loading: () => <WorkspaceLoadingSkeleton /> }
);

const AiDocumentWorkspace = dynamic(
  () => import('./AiDocumentWorkspace').then((m) => m.AiDocumentWorkspace),
  { ssr: false, loading: () => <WorkspaceLoadingSkeleton /> }
);

export function ToolWorkspaceLoader({
  category,
  slug,
  initialTab,
}: {
  category: ToolCategory;
  slug: string;
  initialTab?: 'summarize' | 'chat';
}) {
  if (category === 'organize') {
    return <OrganizeToolsWorkspace slug={slug} />;
  }
  if (category === 'convert') {
    return <ConvertToolsWorkspace slug={slug} />;
  }
  if (category === 'optimize') {
    return <OptimizeToolsWorkspace slug={slug} />;
  }
  if (category === 'edit') {
    return <EditSecurityToolsWorkspace slug={slug} />;
  }
  return (
    <AiDocumentWorkspace
      slug={slug}
      initialTab={initialTab ?? (slug === 'chat-with-pdf' ? 'chat' : 'summarize')}
    />
  );
}
