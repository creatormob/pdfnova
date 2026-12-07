'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Markdown from 'react-markdown';
import {
  AlertCircle,
  Check,
  Copy,
  Download,
  FileSpreadsheet,
  Languages,
  ListChecks,
  Loader2,
  MessageSquareText,
  RotateCcw,
  Send,
  Sparkles,
} from 'lucide-react';
import { extractPdfTextBrowser } from '@/lib/pdf-browser-ops';
import {
  formatFileSize,
  hasPdfMagicHeader,
  sanitizeFilename,
  validateUploadedFile,
} from '@/lib/pdf-helpers';
import { consumeHandoffFiles } from '@/lib/file-handoff';
import { recordRecentTool } from '@/lib/recent-tools';
import { ToolDropzone, ToolErrorBanner, ToolProcessingBar } from './ToolDropzone';

type AiTab = 'summarize' | 'chat' | 'key_points' | 'translate' | 'extract_tables';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
}

const LANGUAGES = [
  'Spanish',
  'French',
  'German',
  'Hindi',
  'Japanese',
  'Chinese (Simplified)',
  'Portuguese',
  'Arabic',
  'Italian',
  'Korean',
];

function extractCsvFromMarkdown(markdown: string): string | null {
  const lines = markdown.split('\n');
  const tableLines = lines.filter((line) => line.trim().startsWith('|') && line.trim().endsWith('|'));
  if (tableLines.length < 2) return null;

  const csvRows: string[] = [];
  for (const line of tableLines) {
    const cells = line
      .trim()
      .slice(1, -1)
      .split('|')
      .map((c) => c.trim());
    // Skip separator row like | --- | --- |
    if (cells.every((c) => /^:?-{2,}:?$/.test(c))) continue;
    csvRows.push(
      cells
        .map((cell) => `"${cell.replace(/"/g, '""')}"`)
        .join(',')
    );
  }
  return csvRows.length >= 2 ? csvRows.join('\n') : null;
}

export function AiDocumentWorkspace({
  initialTab = 'summarize',
  slug = 'ai-tools',
}: {
  initialTab?: AiTab;
  slug?: string;
}) {
  const [activeTab, setActiveTab] = useState<AiTab>(initialTab);
  const [aiConfigured, setAiConfigured] = useState<boolean | null>(null);

  const [docInfo, setDocInfo] = useState<{
    name: string;
    size: number;
    pageCount: number;
    wordCount: number;
    fullText: string;
  } | null>(null);

  const [extracting, setExtracting] = useState(false);
  const [extractProgress, setExtractProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);

  // Summarizer / Key Points / Translate / Tables state
  const [summaryStyle, setSummaryStyle] = useState<'executive' | 'brief' | 'detailed'>('executive');
  const [targetLanguage, setTargetLanguage] = useState('Spanish');
  const [runningAi, setRunningAi] = useState(false);
  const [aiOutput, setAiOutput] = useState<string | null>(null);
  const [truncatedNote, setTruncatedNote] = useState(false);
  const [copied, setCopied] = useState(false);

  // Chat state
  const [chatHistory, setChatHistory] = useState<ChatMessage[]>([]);
  const [question, setQuestion] = useState('');

  useEffect(() => {
    if (slug === 'pdf-summarizer' || slug === 'chat-with-pdf') {
      recordRecentTool(slug);
    }
    fetch('/api/ai/document')
      .then((res) => res.json())
      .then((data) => setAiConfigured(Boolean(data.configured)))
      .catch(() => setAiConfigured(false));
  }, [slug]);

  const loadPdf = useCallback(async (incoming: File[]) => {
    const file = incoming[0];
    if (!file) return;
    setError(null);
    setAiOutput(null);
    setChatHistory([]);
    setTruncatedNote(false);

    const check = validateUploadedFile(file, ['pdf']);
    if (!check.valid) {
      setError(check.error || 'Upload a valid PDF file.');
      return;
    }

    const bytes = new Uint8Array(await file.arrayBuffer());
    if (!hasPdfMagicHeader(bytes)) {
      setError(`"${file.name}" does not appear to be a valid PDF file.`);
      return;
    }

    setExtracting(true);
    setExtractProgress(10);
    try {
      const extracted = await extractPdfTextBrowser(bytes, (pct) => setExtractProgress(pct));
      if (extracted.wordCount === 0) {
        setError(
          'No selectable text was found in this PDF. Scanned image-only PDFs require OCR before text analysis.'
        );
        return;
      }
      setDocInfo({
        name: file.name,
        size: file.size,
        pageCount: extracted.totalPages,
        wordCount: extracted.wordCount,
        fullText: extracted.fullText,
      });
    } catch {
      setError(
        `Could not read "${file.name}". If it is password-protected, use Unlock PDF first.`
      );
    } finally {
      setExtracting(false);
    }
  }, []);

  useEffect(() => {
    const id = window.requestAnimationFrame(() => {
      const handedOff = consumeHandoffFiles();
      if (handedOff.length > 0) {
        void loadPdf(handedOff);
      }
    });
    return () => window.cancelAnimationFrame(id);
  }, [loadPdf]);

  const handleReset = () => {
    setDocInfo(null);
    setAiOutput(null);
    setChatHistory([]);
    setQuestion('');
    setError(null);
    setTruncatedNote(false);
  };

  const runAnalysis = async (action: Exclude<AiTab, 'chat'>) => {
    if (!docInfo) return;
    setError(null);
    setRunningAi(true);
    setAiOutput(null);

    try {
      const res = await fetch('/api/ai/document', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action,
          text: docInfo.fullText,
          summaryStyle,
          targetLanguage,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (data.configured === false) setAiConfigured(false);
        setError(data.error || 'AI analysis failed.');
        return;
      }
      setAiOutput(data.result);
      setTruncatedNote(Boolean(data.truncated));
    } catch {
      setError('Network error while contacting the AI document endpoint.');
    } finally {
      setRunningAi(false);
    }
  };

  const handleChatSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!docInfo || !question.trim() || runningAi) return;
    const q = question.trim();
    setQuestion('');
    setError(null);

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: q,
    };
    const nextHistory = [...chatHistory, userMsg];
    setChatHistory(nextHistory);
    setRunningAi(true);

    try {
      const res = await fetch('/api/ai/document', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'chat',
          text: docInfo.fullText,
          question: q,
          history: chatHistory.map((m) => ({ role: m.role, content: m.content })),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (data.configured === false) setAiConfigured(false);
        setError(data.error || 'Could not answer your question.');
        return;
      }
      setChatHistory((prev) => [
        ...prev,
        { id: `a-${Date.now()}`, role: 'assistant', content: data.result },
      ]);
      setTruncatedNote(Boolean(data.truncated));
    } catch {
      setError('Network error while sending your question.');
    } finally {
      setRunningAi(false);
    }
  };

  const handleCopy = async () => {
    if (!aiOutput) return;
    try {
      await navigator.clipboard.writeText(aiOutput);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard rejection
    }
  };

  const csvData = activeTab === 'extract_tables' && aiOutput ? extractCsvFromMarkdown(aiOutput) : null;

  const handleDownloadCsv = () => {
    if (!csvData || !docInfo) return;
    const blob = new Blob([csvData], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = sanitizeFilename(docInfo.name, 'tables', 'csv');
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Unconfigured Key Notice */}
      {aiConfigured === false && (
        <div className="flex items-start gap-3 rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/30 px-4 py-3.5 text-sm text-amber-900 dark:text-amber-200">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden="true" />
          <div>
            <p className="font-medium">Optional AI API not configured on server</p>
            <p className="mt-0.5 text-xs text-amber-800 dark:text-amber-300">
              You can still upload PDFs to inspect locally extracted text below. To enable live AI
              summaries, Q&amp;A chat, translation, and table extraction, configure{' '}
              <code className="font-mono">GEMINI_API_KEY</code> in your server environment. All 23
              core PDF tools work offline without any API key.
            </p>
          </div>
        </div>
      )}

      <ToolErrorBanner message={error} onDismiss={() => setError(null)} />

      {/* Upload or Loaded Document */}
      {extracting ? (
        <ToolProcessingBar
          label="Extracting text locally in your browser..."
          progress={extractProgress}
        />
      ) : !docInfo ? (
        <ToolDropzone
          accept=".pdf,application/pdf"
          label="Upload a PDF to summarize, chat, translate, or extract tables"
          hint="Text is extracted locally in your browser first · Up to 50 MB"
          onFilesAdded={(incoming) => void loadPdf(incoming)}
        />
      ) : (
        <div className="space-y-6">
          {/* Loaded Document Summary Bar */}
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-zinc-200 dark:border-zinc-800 pb-4">
            <div>
              <p className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">
                {docInfo.name}
              </p>
              <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400 font-mono tabular-nums">
                {docInfo.pageCount} page{docInfo.pageCount === 1 ? '' : 's'} &middot;{' '}
                {docInfo.wordCount.toLocaleString()} words extracted &middot;{' '}
                {formatFileSize(docInfo.size)}
              </p>
            </div>
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-300 dark:border-zinc-700 px-3.5 py-2 text-sm font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              Remove Document
            </button>
          </div>

          {/* Mode Tabs */}
          <div
            role="tablist"
            aria-label="AI document tools"
            className="flex items-center gap-1.5 overflow-x-auto pb-1"
          >
            {(
              [
                { id: 'summarize', label: 'Summarize', Icon: Sparkles },
                { id: 'chat', label: 'Chat with PDF', Icon: MessageSquareText },
                { id: 'key_points', label: 'Key Points', Icon: ListChecks },
                { id: 'translate', label: 'Translate', Icon: Languages },
                { id: 'extract_tables', label: 'Extract Tables', Icon: FileSpreadsheet },
              ] as const
            ).map(({ id, label, Icon }) => {
              const active = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    setActiveTab(id);
                    setError(null);
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-sm font-medium whitespace-nowrap shrink-0 transition-colors ${
                    active
                      ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-950'
                      : 'border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                  }`}
                >
                  <Icon className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                  {label}
                </button>
              );
            })}
          </div>

          {/* Tab Content: Summarize / Key Points / Translate / Tables */}
          {activeTab !== 'chat' ? (
            <div className="space-y-5">
              <div className="flex flex-wrap items-end justify-between gap-4 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-[#FAFAFB] dark:bg-zinc-950/50 p-4">
                {activeTab === 'summarize' && (
                  <div className="min-w-[220px]">
                    <label
                      htmlFor="summary-style"
                      className="block text-xs font-medium text-zinc-600 dark:text-zinc-400"
                    >
                      Summary depth
                    </label>
                    <select
                      id="summary-style"
                      value={summaryStyle}
                      onChange={(e) =>
                        setSummaryStyle(e.target.value as 'executive' | 'brief' | 'detailed')
                      }
                      className="mt-1.5 w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-2 text-sm text-zinc-900 dark:text-zinc-100"
                    >
                      <option value="brief">Brief (1 paragraph + 5 bullets)</option>
                      <option value="executive">Executive Summary (Balanced)</option>
                      <option value="detailed">Detailed Section-by-Section</option>
                    </select>
                  </div>
                )}

                {activeTab === 'translate' && (
                  <div className="min-w-[220px]">
                    <label
                      htmlFor="translate-lang"
                      className="block text-xs font-medium text-zinc-600 dark:text-zinc-400"
                    >
                      Target language
                    </label>
                    <select
                      id="translate-lang"
                      value={targetLanguage}
                      onChange={(e) => setTargetLanguage(e.target.value)}
                      className="mt-1.5 w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-2 text-sm text-zinc-900 dark:text-zinc-100"
                    >
                      {LANGUAGES.map((lang) => (
                        <option key={lang} value={lang}>
                          {lang}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {activeTab === 'key_points' && (
                  <p className="text-sm text-zinc-600 dark:text-zinc-400">
                    Extract major takeaways, dates, figures, and action items with page citations.
                  </p>
                )}

                {activeTab === 'extract_tables' && (
                  <p className="text-sm text-zinc-600 dark:text-zinc-400">
                    Detect structured tables and schedules in the document and export as CSV.
                  </p>
                )}

                <button
                  type="button"
                  disabled={runningAi}
                  onClick={() => void runAnalysis(activeTab)}
                  className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50 transition-colors whitespace-nowrap"
                >
                  {runningAi ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      Analyzing...
                    </>
                  ) : activeTab === 'summarize' ? (
                    'Generate Summary'
                  ) : activeTab === 'key_points' ? (
                    'Extract Key Points'
                  ) : activeTab === 'translate' ? (
                    `Translate to ${targetLanguage}`
                  ) : (
                    'Extract Tables'
                  )}
                </button>
              </div>

              {aiOutput && (
                <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950/60 p-6">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 dark:border-zinc-800 pb-3 mb-4">
                    <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                      AI Analysis Result
                      {truncatedNote ? ' · First 100,000 characters analyzed' : ''}
                    </span>
                    <div className="flex items-center gap-2">
                      {csvData && (
                        <button
                          type="button"
                          onClick={handleDownloadCsv}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-700"
                        >
                          <Download className="h-3.5 w-3.5" aria-hidden="true" />
                          Download CSV
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => void handleCopy()}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 px-3 py-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                      >
                        {copied ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                            Copied
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                            Copy Markdown
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                  <div className="prose prose-sm prose-zinc dark:prose-invert max-w-none overflow-x-auto">
                    <Markdown>{aiOutput}</Markdown>
                  </div>
                </div>
              )}
            </div>
          ) : (
            /* Chat with PDF Interface */
            <div className="space-y-4">
              <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-[#FAFAFB] dark:bg-zinc-950/50 p-4 min-h-[260px] max-h-[460px] overflow-y-auto space-y-4">
                {chatHistory.length === 0 ? (
                  <div className="py-8 text-center">
                    <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                      Ask a question about &ldquo;{docInfo.name}&rdquo;
                    </p>
                    <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                      Answers are grounded in your extracted PDF text and cite page numbers.
                    </p>
                    <div className="mt-4 flex flex-wrap justify-center gap-2">
                      {[
                        'What is the main conclusion of this document?',
                        'List all dates, deadlines, or financial numbers mentioned.',
                        'Are there any risks or obligations highlighted?',
                      ].map((prompt) => (
                        <button
                          key={prompt}
                          type="button"
                          onClick={() => setQuestion(prompt)}
                          className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-3 py-1.5 text-xs text-zinc-700 dark:text-zinc-300 hover:border-indigo-500 transition-colors"
                        >
                          {prompt}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  chatHistory.map((msg) => (
                    <div
                      key={msg.id}
                      className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                    >
                      <div
                        className={`max-w-[85%] rounded-xl px-4 py-3 text-sm ${
                          msg.role === 'user'
                            ? 'bg-indigo-600 text-white'
                            : 'border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100'
                        }`}
                      >
                        {msg.role === 'user' ? (
                          <p>{msg.content}</p>
                        ) : (
                          <div className="prose prose-sm prose-zinc dark:prose-invert max-w-none">
                            <Markdown>{msg.content}</Markdown>
                          </div>
                        )}
                      </div>
                    </div>
                  ))
                )}

                {runningAi && (
                  <div className="flex items-center gap-2 text-xs text-zinc-500">
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-indigo-600" aria-hidden="true" />
                    Reading document and drafting answer...
                  </div>
                )}
              </div>

              <form onSubmit={(e) => void handleChatSubmit(e)} className="flex gap-2.5">
                <input
                  type="text"
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  placeholder="Ask a question about this PDF..."
                  aria-label="Ask a question about your PDF"
                  className="flex-1 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3.5 py-2.5 text-sm text-zinc-900 dark:text-zinc-100 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
                <button
                  type="submit"
                  disabled={runningAi || !question.trim()}
                  className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50 transition-colors"
                >
                  <Send className="h-4 w-4" aria-hidden="true" />
                  Ask
                </button>
              </form>
            </div>
          )}

          {/* Local Extracted Text Preview Disclosure */}
          <details className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-[#FAFAFB] dark:bg-zinc-950/40 p-4">
            <summary className="cursor-pointer text-xs font-medium text-zinc-700 dark:text-zinc-300">
              Inspect locally extracted PDF text ({docInfo.fullText.length.toLocaleString()} characters)
            </summary>
            <pre className="mt-3 max-h-56 overflow-y-auto whitespace-pre-wrap rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-3 font-mono text-xs text-zinc-700 dark:text-zinc-300">
              {docInfo.fullText.slice(0, 8000)}
              {docInfo.fullText.length > 8000 ? '\n\n... (preview truncated to first 8,000 characters)' : ''}
            </pre>
          </details>
        </div>
      )}
    </div>
  );
}
