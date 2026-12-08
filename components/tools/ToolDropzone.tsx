'use client';

import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileUp,
  FolderOpen,
  Loader2,
  RotateCcw,
} from 'lucide-react';
import { formatFileSize, MAX_FREE_FILE_SIZE_BYTES } from '@/lib/pdf-helpers';

export interface ProcessedOutput {
  blob: Blob;
  url: string;
  filename: string;
  sizeBytes: number;
  summary?: string;
  secondaryDetail?: string;
}

export function ToolDropzone({
  accept,
  multiple = false,
  label,
  hint,
  onFilesAdded,
  compact = false,
}: {
  accept: string;
  multiple?: boolean;
  label: string;
  hint?: string;
  onFilesAdded: (files: File[]) => void;
  compact?: boolean;
}) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [dragging, setDragging] = useState(false);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      onFilesAdded(Array.from(e.target.files));
      e.target.value = '';
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      onFilesAdded(Array.from(e.dataTransfer.files));
    }
  };

  if (compact) {
    return (
      <div className="inline-flex">
        <input
          ref={inputRef}
          type="file"
          accept={accept}
          multiple={multiple}
          onChange={handleChange}
          aria-label={label}
          className="sr-only"
        />
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          className="inline-flex items-center gap-2 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3.5 py-2 text-sm font-medium text-zinc-800 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800 transition-colors whitespace-nowrap"
        >
          <FileUp className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
          {label}
        </button>
      </div>
    );
  }

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={handleDrop}
      className={`rounded-xl border-2 border-dashed p-8 sm:p-12 text-center transition-colors duration-150 ${
        dragging
          ? 'border-indigo-600 bg-indigo-50/60 dark:bg-indigo-950/30'
          : 'border-zinc-300 dark:border-zinc-700 bg-[#FAFAFB] dark:bg-zinc-900/40 hover:border-zinc-400 dark:hover:border-zinc-600'
      }`}
    >
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        multiple={multiple}
        onChange={handleChange}
        aria-label={label}
        className="sr-only"
      />
      <div className="flex flex-col items-center">
        <span className="flex h-12 w-12 items-center justify-center rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-indigo-600 dark:text-indigo-400">
          <FileUp className="h-6 w-6" strokeWidth={1.75} aria-hidden="true" />
        </span>
        <p className="mt-4 text-base font-medium text-zinc-950 dark:text-zinc-50">{label}</p>
        <p className="mt-1.5 text-sm text-zinc-500 dark:text-zinc-400">
          {hint ||
            `Drag and drop here or click below · Max ${formatFileSize(MAX_FREE_FILE_SIZE_BYTES)} per file`}
        </p>
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          className="mt-6 inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-indigo-700 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-zinc-950"
        >
          <FolderOpen className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
          Browse Files
        </button>
      </div>
    </div>
  );
}

export function ToolErrorBanner({
  message,
  onDismiss,
}: {
  message: string | null;
  onDismiss?: () => void;
}) {
  if (!message) return null;
  return (
    <div
      role="alert"
      className="flex items-start gap-3 rounded-xl border border-red-200 dark:border-red-900/70 bg-red-50 dark:bg-red-950/40 px-4 py-3.5 text-sm text-red-800 dark:text-red-200"
    >
      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600 dark:text-red-400" aria-hidden="true" />
      <div className="flex-1">{message}</div>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          className="text-xs font-medium text-red-700 dark:text-red-300 hover:underline shrink-0"
        >
          Dismiss
        </button>
      )}
    </div>
  );
}

export function ToolProcessingBar({
  label,
  progress,
  onCancel,
}: {
  label: string;
  progress: number;
  onCancel?: () => void;
}) {
  const pct = Math.max(5, Math.min(100, Math.round(progress)));
  return (
    <div
      aria-live="polite"
      className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5"
    >
      <div className="flex items-center justify-between gap-4 text-sm">
        <span className="inline-flex items-center gap-2 font-medium text-zinc-900 dark:text-zinc-100 min-w-0">
          <Loader2 className="h-4 w-4 shrink-0 animate-spin text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
          <span className="truncate">{label}</span>
        </span>
        <div className="flex items-center gap-3 shrink-0">
          <span className="font-mono text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
            {pct}%
          </span>
          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="rounded-md border border-zinc-300 dark:border-zinc-700 px-2.5 py-1 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
            >
              Cancel
            </button>
          )}
        </div>
      </div>
      <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800">
        <div
          className="h-full rounded-full bg-indigo-600 transition-all duration-150"
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

export function ToolResultPanel({
  output,
  onReset,
}: {
  output: ProcessedOutput;
  onReset: () => void;
}) {
  return (
    <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/50 dark:bg-emerald-950/20 p-6">
      <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3.5 min-w-0">
          <span className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-emerald-100 dark:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300">
            <CheckCircle2 className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="text-base font-semibold text-zinc-950 dark:text-zinc-50">
              Your file is ready
            </p>
            <p className="mt-0.5 text-sm text-zinc-700 dark:text-zinc-300 truncate">
              {output.filename} &middot;{' '}
              <span className="font-mono tabular-nums">{formatFileSize(output.sizeBytes)}</span>
            </p>
            {output.summary && (
              <p className="mt-1.5 text-xs text-zinc-600 dark:text-zinc-400">{output.summary}</p>
            )}
            {output.secondaryDetail && (
              <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                {output.secondaryDetail}
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <a
            href={output.url}
            download={output.filename}
            className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-indigo-700 transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
          >
            <Download className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            Download File
          </a>
          <button
            type="button"
            onClick={onReset}
            className="inline-flex items-center gap-2 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-4 py-2.5 text-sm font-medium text-zinc-800 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800 transition-colors whitespace-nowrap"
          >
            <RotateCcw className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            Start Over
          </button>
        </div>
      </div>
    </div>
  );
}
