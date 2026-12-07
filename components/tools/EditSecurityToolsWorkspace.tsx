'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  ImagePlus,
  RotateCcw,
  RotateCw,
  Trash2,
  Type,
} from 'lucide-react';
import {
  addImageOverlaysBytes,
  addPageNumbersBytes,
  addTextOverlaysBytes,
  addWatermarkBytes,
  getPdfPageCount,
  protectPdfBytes,
  rotatePagesBytes,
  type ImageOverlayItem,
  type PageNumberOptions,
  type TextOverlayItem,
  type WatermarkOptions,
} from '@/lib/pdf-core-ops';
import { renderSinglePdfPage, unlockPdfBrowser } from '@/lib/pdf-browser-ops';
import {
  formatFileSize,
  hasJpegMagicHeader,
  hasPdfMagicHeader,
  hasPngMagicHeader,
  sanitizeFilename,
  validateUploadedFile,
} from '@/lib/pdf-helpers';
import { consumeHandoffFiles } from '@/lib/file-handoff';
import { recordRecentTool } from '@/lib/recent-tools';
import {
  ToolDropzone,
  ToolErrorBanner,
  ToolProcessingBar,
  ToolResultPanel,
  type ProcessedOutput,
} from './ToolDropzone';

interface PlacedImageItem extends ImageOverlayItem {
  name: string;
  previewUrl: string;
}

export function EditSecurityToolsWorkspace({ slug }: { slug: string }) {
  const isWatermark = slug === 'add-watermark';
  const isPageNumbers = slug === 'add-page-numbers';
  const isTextEditor = slug === 'add-text-to-pdf';
  const isImageEditor = slug === 'add-images-to-pdf';
  const isCombinedEdit = slug === 'edit-pdf';
  const isVisualCanvasTool = isTextEditor || isImageEditor || isCombinedEdit || isWatermark;
  const isProtect = slug === 'protect-pdf';
  const isUnlock = slug === 'unlock-pdf';

  const [fileInfo, setFileInfo] = useState<{
    name: string;
    size: number;
    bytes: Uint8Array;
    pageCount: number;
  } | null>(null);

  // Page preview state
  const [currentPage, setCurrentPage] = useState(1);
  const [previewDataUrl, setPreviewDataUrl] = useState<string | null>(null);
  const [loadingPage, setLoadingPage] = useState(false);

  // Watermark options
  const [watermark, setWatermark] = useState<WatermarkOptions>({
    text: 'CONFIDENTIAL',
    fontSize: 44,
    opacity: 0.25,
    rotation: 45,
    colorHex: '#4F46E5',
    layout: 'center',
  });

  // Page numbers options
  const [pageNumOpts, setPageNumOpts] = useState<PageNumberOptions>({
    position: 'bottom-center',
    format: 'page-of',
    startNumber: 1,
    fontSize: 11,
    skipFirstPage: false,
  });

  // Interactive Edit / Text / Image state
  const [activeEditMode, setActiveEditMode] = useState<'text' | 'image'>(
    isImageEditor ? 'image' : 'text'
  );
  const [draftText, setDraftText] = useState('Approved');
  const [draftFontSize, setDraftFontSize] = useState(16);
  const [draftColor, setDraftColor] = useState('#111827');
  const [textItems, setTextItems] = useState<TextOverlayItem[]>([]);

  const [pendingStamp, setPendingStamp] = useState<{
    name: string;
    bytes: Uint8Array;
    kind: 'png' | 'jpg';
    previewUrl: string;
  } | null>(null);
  const [stampWidthPercent, setStampWidthPercent] = useState(28);
  const [imageItems, setImageItems] = useState<PlacedImageItem[]>([]);
  const [pageRotations, setPageRotations] = useState<Record<number, number>>({});

  // Protect / Unlock options
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [allowPrint, setAllowPrint] = useState(true);
  const [allowCopy, setAllowCopy] = useState(true);

  // Shared status
  const [processing, setProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [output, setOutput] = useState<ProcessedOutput | null>(null);

  useEffect(() => {
    recordRecentTool(slug);
  }, [slug]);

  useEffect(() => {
    return () => {
      if (output?.url) URL.revokeObjectURL(output.url);
    };
  }, [output]);

  const loadPagePreview = useCallback(async (bytes: Uint8Array, pageNum: number) => {
    setLoadingPage(true);
    try {
      const rendered = await renderSinglePdfPage(bytes, pageNum, { scale: 1.25 });
      setPreviewDataUrl(rendered.dataUrl);
    } catch {
      setPreviewDataUrl(null);
    } finally {
      setLoadingPage(false);
    }
  }, []);

  const loadFile = useCallback(
    async (incoming: File[]) => {
      const file = incoming[0];
      if (!file) return;
      setError(null);
      if (output?.url) {
        URL.revokeObjectURL(output.url);
        setOutput(null);
      }

      const check = validateUploadedFile(file, ['pdf']);
      if (!check.valid) {
        setError(check.error || 'Please upload a valid PDF file.');
        return;
      }

      const bytes = new Uint8Array(await file.arrayBuffer());
      if (!hasPdfMagicHeader(bytes)) {
        setError(`"${file.name}" is not a valid PDF document.`);
        return;
      }

      let pageCount = 1;
      if (!isUnlock) {
        try {
          pageCount = await getPdfPageCount(bytes);
        } catch {
          setError(
            `Could not open "${file.name}". If it is encrypted, run Unlock PDF first.`
          );
          return;
        }
      } else {
        try {
          pageCount = await getPdfPageCount(bytes);
        } catch {
          pageCount = 0; // Encrypted PDF will be unlocked once password is entered
        }
      }

      setFileInfo({ name: file.name, size: file.size, bytes, pageCount });
      setCurrentPage(1);
      setTextItems([]);
      setImageItems([]);
      setPageRotations({});

      if (isVisualCanvasTool) {
        void loadPagePreview(bytes, 1);
      }
    },
    [isUnlock, isVisualCanvasTool, loadPagePreview, output]
  );

  useEffect(() => {
    const id = window.requestAnimationFrame(() => {
      const handedOff = consumeHandoffFiles();
      if (handedOff.length > 0) {
        void loadFile(handedOff);
      }
    });
    return () => window.cancelAnimationFrame(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handlePageChange = (nextPage: number) => {
    if (!fileInfo) return;
    const clamped = Math.max(1, Math.min(fileInfo.pageCount, nextPage));
    setCurrentPage(clamped);
    if (isVisualCanvasTool) {
      void loadPagePreview(fileInfo.bytes, clamped);
    }
  };

  const handleStampFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    const check = validateUploadedFile(file, ['png', 'jpg'], 15 * 1024 * 1024);
    if (!check.valid || !check.detectedKind) {
      setError(check.error || 'Upload a PNG or JPG image.');
      return;
    }
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (check.detectedKind === 'png' && !hasPngMagicHeader(bytes)) {
      setError('Invalid PNG image file.');
      return;
    }
    if (check.detectedKind === 'jpg' && !hasJpegMagicHeader(bytes)) {
      setError('Invalid JPG image file.');
      return;
    }
    const previewUrl = URL.createObjectURL(file);
    setPendingStamp({
      name: file.name,
      bytes,
      kind: check.detectedKind === 'png' ? 'png' : 'jpg',
      previewUrl,
    });
    e.target.value = '';
  };

  const handleCanvasClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!isTextEditor && !isImageEditor && !isCombinedEdit) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const xPercent = Math.max(1, Math.min(95, ((e.clientX - rect.left) / rect.width) * 100));
    const yPercent = Math.max(1, Math.min(95, ((e.clientY - rect.top) / rect.height) * 100));

    if (activeEditMode === 'text' && (isTextEditor || isCombinedEdit)) {
      if (!draftText.trim()) {
        setError('Enter text before clicking on the page to place it.');
        return;
      }
      setError(null);
      setTextItems((prev) => [
        ...prev,
        {
          id: `txt-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          pageNumber: currentPage,
          text: draftText.trim(),
          xPercent,
          yPercent,
          fontSize: draftFontSize,
          colorHex: draftColor,
        },
      ]);
    } else if (activeEditMode === 'image' && (isImageEditor || isCombinedEdit)) {
      if (!pendingStamp) {
        setError('Upload a PNG or JPG image first, then click on the page to place it.');
        return;
      }
      setError(null);
      setImageItems((prev) => [
        ...prev,
        {
          id: `img-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          pageNumber: currentPage,
          bytes: pendingStamp.bytes,
          kind: pendingStamp.kind,
          name: pendingStamp.name,
          previewUrl: pendingStamp.previewUrl,
          xPercent,
          yPercent,
          widthPercent: stampWidthPercent,
        },
      ]);
    }
  };

  const handleReset = () => {
    if (output?.url) URL.revokeObjectURL(output.url);
    setOutput(null);
    setFileInfo(null);
    setPreviewDataUrl(null);
    setTextItems([]);
    setImageItems([]);
    setPageRotations({});
    setPassword('');
    setConfirmPassword('');
    setError(null);
    setProgress(0);
  };

  const handleApply = async () => {
    if (!fileInfo) return;
    setError(null);
    setProcessing(true);
    setProgress(20);

    try {
      let outBytes: Uint8Array;
      let suffix = 'edited';
      let summary = '';

      if (isWatermark) {
        setProgress(55);
        outBytes = await addWatermarkBytes(fileInfo.bytes, watermark);
        suffix = 'watermarked';
        summary = `Applied "${watermark.text.trim()}" watermark across ${fileInfo.pageCount} page${fileInfo.pageCount === 1 ? '' : 's'}.`;
      } else if (isPageNumbers) {
        setProgress(55);
        outBytes = await addPageNumbersBytes(fileInfo.bytes, pageNumOpts);
        suffix = 'numbered';
        summary = `Added page numbers to ${fileInfo.pageCount} page${fileInfo.pageCount === 1 ? '' : 's'}.`;
      } else if (isTextEditor) {
        if (textItems.length === 0) {
          throw new Error('Click anywhere on the PDF preview to place at least one text block.');
        }
        setProgress(60);
        outBytes = await addTextOverlaysBytes(fileInfo.bytes, textItems);
        suffix = 'annotated';
        summary = `Embedded ${textItems.length} text annotation${textItems.length === 1 ? '' : 's'} into the PDF.`;
      } else if (isImageEditor) {
        if (imageItems.length === 0) {
          throw new Error('Upload an image and click on the PDF preview to place it first.');
        }
        setProgress(60);
        outBytes = await addImageOverlaysBytes(fileInfo.bytes, imageItems);
        suffix = 'with-images';
        summary = `Embedded ${imageItems.length} image overlay${imageItems.length === 1 ? '' : 's'} into the PDF.`;
      } else if (isCombinedEdit) {
        const hasRotations = Object.values(pageRotations).some((d) => d % 360 !== 0);
        if (textItems.length === 0 && imageItems.length === 0 && !hasRotations) {
          throw new Error('Add text, place an image, or rotate a page before saving.');
        }
        let working = fileInfo.bytes;
        if (textItems.length > 0) {
          working = await addTextOverlaysBytes(working, textItems);
        }
        setProgress(50);
        if (imageItems.length > 0) {
          working = await addImageOverlaysBytes(working, imageItems);
        }
        setProgress(75);
        if (hasRotations) {
          working = await rotatePagesBytes(working, pageRotations);
        }
        outBytes = working;
        suffix = 'edited';
        summary = `Saved edits (${textItems.length} text, ${imageItems.length} image${imageItems.length === 1 ? '' : 's'}).`;
      } else if (isProtect) {
        if (password.length < 4) {
          throw new Error('Enter a password of at least 4 characters.');
        }
        if (password !== confirmPassword) {
          throw new Error('Passwords do not match.');
        }
        setProgress(55);
        outBytes = await protectPdfBytes(fileInfo.bytes, {
          userPassword: password,
          allowPrint,
          allowCopy,
        });
        suffix = 'protected';
        summary = 'Encrypted with 128-bit PDF Standard Security. A password is now required to open this file.';
      } else if (isUnlock) {
        const res = await unlockPdfBrowser(fileInfo.bytes, password, (p) => setProgress(p));
        outBytes = res.outputBytes;
        suffix = 'unlocked';
        summary =
          res.method === 'lossless'
            ? `Unlocked ${res.pageCount} page${res.pageCount === 1 ? '' : 's'} losslessly.`
            : `Decrypted and saved ${res.pageCount} unlocked page${res.pageCount === 1 ? '' : 's'} ready for viewing without a password.`;
      } else {
        throw new Error('Unsupported edit operation.');
      }

      setProgress(100);
      const blob = new Blob([outBytes.buffer as ArrayBuffer], { type: 'application/pdf' });
      const url = URL.createObjectURL(blob);
      setOutput({
        blob,
        url,
        filename: sanitizeFilename(fileInfo.name, suffix, 'pdf'),
        sizeBytes: blob.size,
        summary,
      });
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to process PDF.');
    } finally {
      setProcessing(false);
    }
  };

  if (!fileInfo) {
    return (
      <div className="space-y-4">
        <ToolErrorBanner message={error} onDismiss={() => setError(null)} />
        <ToolDropzone
          accept=".pdf,application/pdf"
          label={
            isProtect
              ? 'Drop the PDF you want to password-protect'
              : isUnlock
              ? 'Drop the password-protected PDF to unlock'
              : 'Drop your PDF file here'
          }
          onFilesAdded={(incoming) => void loadFile(incoming)}
        />
      </div>
    );
  }

  const pageTextItems = textItems.filter((t) => t.pageNumber === currentPage);
  const pageImageItems = imageItems.filter((img) => img.pageNumber === currentPage);
  const currentRotation = pageRotations[currentPage] || 0;

  return (
    <div className="space-y-6">
      <ToolErrorBanner message={error} onDismiss={() => setError(null)} />

      {/* Top Info Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-zinc-200 dark:border-zinc-800 pb-4">
        <div>
          <p className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">{fileInfo.name}</p>
          <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400 font-mono tabular-nums">
            {fileInfo.pageCount > 0 ? `${fileInfo.pageCount} pages · ` : ''}
            {formatFileSize(fileInfo.size)}
          </p>
        </div>
        <button
          type="button"
          onClick={handleReset}
          className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-300 dark:border-zinc-700 px-3.5 py-2 text-sm font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800"
        >
          <RotateCcw className="h-4 w-4" aria-hidden="true" />
          Reset
        </button>
      </div>

      {/* ADD WATERMARK */}
      {isWatermark && (
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          <div className="lg:col-span-5 space-y-4">
            <div>
              <label htmlFor="wm-text" className="block text-sm font-medium text-zinc-900 dark:text-zinc-100">
                Watermark text
              </label>
              <input
                id="wm-text"
                type="text"
                value={watermark.text}
                onChange={(e) => setWatermark((w) => ({ ...w, text: e.target.value }))}
                placeholder="CONFIDENTIAL"
                className="mt-1.5 w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3.5 py-2 text-sm text-zinc-900 dark:text-zinc-100"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="wm-layout" className="block text-xs font-medium text-zinc-600 dark:text-zinc-400">
                  Placement
                </label>
                <select
                  id="wm-layout"
                  value={watermark.layout}
                  onChange={(e) =>
                    setWatermark((w) => ({
                      ...w,
                      layout: e.target.value as WatermarkOptions['layout'],
                    }))
                  }
                  className="mt-1 w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-sm text-zinc-900 dark:text-zinc-100"
                >
                  <option value="center">Center</option>
                  <option value="tile">Diagonal Tile</option>
                  <option value="top-right">Top Right</option>
                  <option value="bottom-right">Bottom Right</option>
                </select>
              </div>
              <div>
                <label htmlFor="wm-color" className="block text-xs font-medium text-zinc-600 dark:text-zinc-400">
                  Color
                </label>
                <input
                  id="wm-color"
                  type="color"
                  value={watermark.colorHex}
                  onChange={(e) => setWatermark((w) => ({ ...w, colorHex: e.target.value }))}
                  className="mt-1 h-10 w-full cursor-pointer rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 p-1"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label htmlFor="wm-size" className="block text-xs font-medium text-zinc-600 dark:text-zinc-400">
                  Size ({watermark.fontSize}pt)
                </label>
                <input
                  id="wm-size"
                  type="range"
                  min={16}
                  max={96}
                  value={watermark.fontSize}
                  onChange={(e) => setWatermark((w) => ({ ...w, fontSize: Number(e.target.value) }))}
                  className="mt-2 w-full accent-indigo-600"
                />
              </div>
              <div>
                <label htmlFor="wm-opacity" className="block text-xs font-medium text-zinc-600 dark:text-zinc-400">
                  Opacity ({Math.round(watermark.opacity * 100)}%)
                </label>
                <input
                  id="wm-opacity"
                  type="range"
                  min={0.1}
                  max={0.9}
                  step={0.05}
                  value={watermark.opacity}
                  onChange={(e) => setWatermark((w) => ({ ...w, opacity: Number(e.target.value) }))}
                  className="mt-2 w-full accent-indigo-600"
                />
              </div>
              <div>
                <label htmlFor="wm-rot" className="block text-xs font-medium text-zinc-600 dark:text-zinc-400">
                  Angle ({watermark.rotation}&deg;)
                </label>
                <input
                  id="wm-rot"
                  type="range"
                  min={-90}
                  max={90}
                  step={15}
                  value={watermark.rotation}
                  onChange={(e) => setWatermark((w) => ({ ...w, rotation: Number(e.target.value) }))}
                  className="mt-2 w-full accent-indigo-600"
                />
              </div>
            </div>
          </div>

          {/* Live Preview */}
          <div className="lg:col-span-7 flex flex-col items-center">
            <div className="relative w-full max-w-sm overflow-hidden rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white">
              {previewDataUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={previewDataUrl} alt="Page 1 watermark preview" className="w-full h-auto block" />
              ) : (
                <div className="aspect-[3/4] flex items-center justify-center text-xs text-zinc-400">
                  Loading preview...
                </div>
              )}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-hidden"
              >
                <span
                  style={{
                    color: watermark.colorHex,
                    opacity: watermark.opacity,
                    transform: `rotate(${-watermark.rotation}deg)`,
                    fontSize: `${Math.max(14, watermark.fontSize * 0.65)}px`,
                  }}
                  className="font-bold tracking-wide select-none whitespace-nowrap"
                >
                  {watermark.text || 'WATERMARK'}
                </span>
              </div>
            </div>
            <p className="mt-2 text-xs text-zinc-500">Live preview on Page 1</p>
          </div>
        </div>
      )}

      {/* ADD PAGE NUMBERS */}
      {isPageNumbers && (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label htmlFor="pn-pos" className="block text-xs font-medium text-zinc-600 dark:text-zinc-400">
              Position
            </label>
            <select
              id="pn-pos"
              value={pageNumOpts.position}
              onChange={(e) =>
                setPageNumOpts((p) => ({
                  ...p,
                  position: e.target.value as PageNumberOptions['position'],
                }))
              }
              className="mt-1.5 w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-sm text-zinc-900 dark:text-zinc-100"
            >
              <option value="bottom-center">Bottom Center</option>
              <option value="bottom-right">Bottom Right</option>
              <option value="bottom-left">Bottom Left</option>
              <option value="top-center">Top Center</option>
              <option value="top-right">Top Right</option>
            </select>
          </div>

          <div>
            <label htmlFor="pn-fmt" className="block text-xs font-medium text-zinc-600 dark:text-zinc-400">
              Format
            </label>
            <select
              id="pn-fmt"
              value={pageNumOpts.format}
              onChange={(e) =>
                setPageNumOpts((p) => ({
                  ...p,
                  format: e.target.value as PageNumberOptions['format'],
                }))
              }
              className="mt-1.5 w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-sm text-zinc-900 dark:text-zinc-100"
            >
              <option value="number">1, 2, 3</option>
              <option value="slash">1 / {fileInfo.pageCount}</option>
              <option value="page-of">Page 1 of {fileInfo.pageCount}</option>
            </select>
          </div>

          <div>
            <label htmlFor="pn-start" className="block text-xs font-medium text-zinc-600 dark:text-zinc-400">
              Starting number
            </label>
            <input
              id="pn-start"
              type="number"
              min={1}
              value={pageNumOpts.startNumber}
              onChange={(e) =>
                setPageNumOpts((p) => ({
                  ...p,
                  startNumber: Math.max(1, Number(e.target.value) || 1),
                }))
              }
              className="mt-1.5 w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-sm font-mono text-zinc-900 dark:text-zinc-100"
            />
          </div>

          <div>
            <label htmlFor="pn-size" className="block text-xs font-medium text-zinc-600 dark:text-zinc-400">
              Font size (pt)
            </label>
            <input
              id="pn-size"
              type="number"
              min={8}
              max={28}
              value={pageNumOpts.fontSize}
              onChange={(e) =>
                setPageNumOpts((p) => ({
                  ...p,
                  fontSize: Math.max(8, Math.min(28, Number(e.target.value) || 11)),
                }))
              }
              className="mt-1.5 w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-sm font-mono text-zinc-900 dark:text-zinc-100"
            />
          </div>

          <div className="sm:col-span-2 lg:col-span-4">
            <label className="inline-flex items-center gap-2 text-sm text-zinc-700 dark:text-zinc-300 cursor-pointer">
              <input
                type="checkbox"
                checked={pageNumOpts.skipFirstPage}
                onChange={(e) =>
                  setPageNumOpts((p) => ({ ...p, skipFirstPage: e.target.checked }))
                }
                className="h-4 w-4 rounded border-zinc-300 text-indigo-600 focus:ring-indigo-600"
              />
              Skip first page (recommended for cover pages)
            </label>
          </div>
        </div>
      )}

      {/* VISUAL INTERACTIVE EDITOR (Add Text / Add Images / Edit PDF) */}
      {(isTextEditor || isImageEditor || isCombinedEdit) && (
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          {/* Controls Column */}
          <div className="lg:col-span-5 space-y-5">
            {isCombinedEdit && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setActiveEditMode('text')}
                  className={`flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-sm font-medium transition-colors ${
                    activeEditMode === 'text'
                      ? 'border-indigo-600 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300'
                      : 'border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300'
                  }`}
                >
                  <Type className="h-4 w-4" aria-hidden="true" />
                  Add Text
                </button>
                <button
                  type="button"
                  onClick={() => setActiveEditMode('image')}
                  className={`flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-sm font-medium transition-colors ${
                    activeEditMode === 'image'
                      ? 'border-indigo-600 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300'
                      : 'border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300'
                  }`}
                >
                  <ImagePlus className="h-4 w-4" aria-hidden="true" />
                  Add Image
                </button>
              </div>
            )}

            {(isTextEditor || (isCombinedEdit && activeEditMode === 'text')) && (
              <div className="space-y-3 rounded-xl border border-zinc-200 dark:border-zinc-800 p-4 bg-[#FAFAFB] dark:bg-zinc-950/50">
                <p className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
                  1. Enter text below, then 2. Click anywhere on the page preview to place it.
                </p>
                <div>
                  <label htmlFor="edit-text-val" className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                    Text content
                  </label>
                  <input
                    id="edit-text-val"
                    type="text"
                    value={draftText}
                    onChange={(e) => setDraftText(e.target.value)}
                    placeholder="Type text to stamp..."
                    className="mt-1 w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-2 text-sm text-zinc-900 dark:text-zinc-100"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="edit-font-size" className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                      Font size ({draftFontSize}pt)
                    </label>
                    <input
                      id="edit-font-size"
                      type="range"
                      min={10}
                      max={48}
                      value={draftFontSize}
                      onChange={(e) => setDraftFontSize(Number(e.target.value))}
                      className="mt-2 w-full accent-indigo-600"
                    />
                  </div>
                  <div>
                    <label htmlFor="edit-font-color" className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                      Text color
                    </label>
                    <input
                      id="edit-font-color"
                      type="color"
                      value={draftColor}
                      onChange={(e) => setDraftColor(e.target.value)}
                      className="mt-1 h-9 w-full cursor-pointer rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white p-1"
                    />
                  </div>
                </div>
              </div>
            )}

            {(isImageEditor || (isCombinedEdit && activeEditMode === 'image')) && (
              <div className="space-y-3 rounded-xl border border-zinc-200 dark:border-zinc-800 p-4 bg-[#FAFAFB] dark:bg-zinc-950/50">
                <p className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
                  1. Upload a PNG/JPG stamp or signature, then 2. Click on the page preview to place it.
                </p>
                <label className="block">
                  <span className="sr-only">Choose overlay PNG or JPG image</span>
                  <input
                    type="file"
                    accept=".png,.jpg,.jpeg,image/png,image/jpeg"
                    onChange={(e) => void handleStampFileChange(e)}
                    className="block w-full text-xs text-zinc-600 dark:text-zinc-400 file:mr-3 file:rounded-lg file:border-0 file:bg-indigo-600 file:px-3.5 file:py-2 file:text-xs file:font-medium file:text-white hover:file:bg-indigo-700"
                  />
                </label>
                {pendingStamp && (
                  <p className="text-xs text-emerald-700 dark:text-emerald-400">
                    Ready to place: {pendingStamp.name}
                  </p>
                )}
                <div>
                  <label htmlFor="stamp-width" className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                    Image width ({stampWidthPercent}% of page)
                  </label>
                  <input
                    id="stamp-width"
                    type="range"
                    min={10}
                    max={80}
                    value={stampWidthPercent}
                    onChange={(e) => setStampWidthPercent(Number(e.target.value))}
                    className="mt-2 w-full accent-indigo-600"
                  />
                </div>
              </div>
            )}

            {isCombinedEdit && (
              <div className="flex items-center justify-between rounded-xl border border-zinc-200 dark:border-zinc-800 px-4 py-3">
                <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  Rotate Page {currentPage} ({currentRotation}&deg;)
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setPageRotations((prev) => ({
                      ...prev,
                      [currentPage]: ((prev[currentPage] || 0) + 90) % 360,
                    }))
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-300 dark:border-zinc-700 px-3 py-1.5 text-xs font-medium hover:bg-zinc-100 dark:hover:bg-zinc-800"
                >
                  <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
                  +90&deg;
                </button>
              </div>
            )}

            {/* Placed Items List */}
            {(textItems.length > 0 || imageItems.length > 0) && (
              <div className="space-y-2">
                <p className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                  Placed edits ({textItems.length + imageItems.length})
                </p>
                <ul className="space-y-1.5 max-h-48 overflow-y-auto">
                  {textItems.map((item) => (
                    <li
                      key={item.id}
                      className="flex items-center justify-between gap-2 rounded-lg border border-zinc-200 dark:border-zinc-800 px-3 py-2 text-xs"
                    >
                      <span className="truncate text-zinc-800 dark:text-zinc-200">
                        P.{item.pageNumber} &middot; &ldquo;{item.text}&rdquo;
                      </span>
                      <button
                        type="button"
                        onClick={() => setTextItems((prev) => prev.filter((x) => x.id !== item.id))}
                        aria-label={`Remove text ${item.text}`}
                        className="text-red-600 dark:text-red-400 hover:underline shrink-0"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </li>
                  ))}
                  {imageItems.map((item) => (
                    <li
                      key={item.id}
                      className="flex items-center justify-between gap-2 rounded-lg border border-zinc-200 dark:border-zinc-800 px-3 py-2 text-xs"
                    >
                      <span className="truncate text-zinc-800 dark:text-zinc-200">
                        P.{item.pageNumber} &middot; Image: {item.name}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setImageItems((prev) => prev.filter((x) => x.id !== item.id))
                        }
                        aria-label={`Remove image ${item.name}`}
                        className="text-red-600 dark:text-red-400 hover:underline shrink-0"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          {/* Interactive Clickable Page Canvas */}
          <div className="lg:col-span-7 flex flex-col items-center">
            <div className="mb-3 flex items-center gap-3">
              <button
                type="button"
                disabled={currentPage <= 1}
                onClick={() => handlePageChange(currentPage - 1)}
                aria-label="Previous page"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-300 dark:border-zinc-700 disabled:opacity-40"
              >
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              </button>
              <span className="text-xs font-mono text-zinc-700 dark:text-zinc-300 tabular-nums">
                Page {currentPage} of {fileInfo.pageCount}
              </span>
              <button
                type="button"
                disabled={currentPage >= fileInfo.pageCount}
                onClick={() => handlePageChange(currentPage + 1)}
                aria-label="Next page"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-300 dark:border-zinc-700 disabled:opacity-40"
              >
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div
              onClick={handleCanvasClick}
              role="button"
              tabIndex={0}
              aria-label="Click on PDF page preview to place text or image"
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                }
              }}
              className="relative w-full max-w-lg cursor-crosshair overflow-hidden rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white shadow-sm"
            >
              {loadingPage || !previewDataUrl ? (
                <div className="aspect-[3/4] flex items-center justify-center text-xs text-zinc-400">
                  Rendering page {currentPage}...
                </div>
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={previewDataUrl}
                  alt={`PDF page ${currentPage}`}
                  style={{ transform: `rotate(${currentRotation}deg)` }}
                  className="w-full h-auto block select-none"
                />
              )}

              {/* Placed Text Markers */}
              {pageTextItems.map((item) => (
                <span
                  key={item.id}
                  style={{
                    left: `${item.xPercent}%`,
                    top: `${item.yPercent}%`,
                    color: item.colorHex,
                    fontSize: `${Math.max(10, item.fontSize * 0.78)}px`,
                  }}
                  className="pointer-events-none absolute font-sans font-medium whitespace-nowrap rounded border border-indigo-500/60 bg-indigo-50/40 px-1"
                >
                  {item.text}
                </span>
              ))}

              {/* Placed Image Markers */}
              {pageImageItems.map((item) => (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  key={item.id}
                  src={item.previewUrl}
                  alt={item.name}
                  style={{
                    left: `${item.xPercent}%`,
                    top: `${item.yPercent}%`,
                    width: `${item.widthPercent}%`,
                  }}
                  className="pointer-events-none absolute border border-indigo-500/60"
                />
              ))}
            </div>
          </div>
        </div>
      )}

      {/* PROTECT PDF */}
      {isProtect && (
        <div className="max-w-lg space-y-4">
          <div>
            <label htmlFor="protect-pw" className="block text-sm font-medium text-zinc-900 dark:text-zinc-100">
              Document password
            </label>
            <div className="relative mt-1.5">
              <input
                id="protect-pw"
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 4 characters"
                className="w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3.5 py-2.5 pr-10 text-sm text-zinc-900 dark:text-zinc-100"
              />
              <button
                type="button"
                onClick={() => setShowPassword((s) => !s)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <div>
            <label htmlFor="protect-confirm" className="block text-sm font-medium text-zinc-900 dark:text-zinc-100">
              Confirm password
            </label>
            <input
              id="protect-confirm"
              type={showPassword ? 'text' : 'password'}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Re-enter password"
              className="mt-1.5 w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3.5 py-2.5 text-sm text-zinc-900 dark:text-zinc-100"
            />
          </div>

          <div className="flex flex-wrap gap-5 pt-1">
            <label className="inline-flex items-center gap-2 text-sm text-zinc-700 dark:text-zinc-300 cursor-pointer">
              <input
                type="checkbox"
                checked={allowPrint}
                onChange={(e) => setAllowPrint(e.target.checked)}
                className="h-4 w-4 rounded border-zinc-300 text-indigo-600"
              />
              Allow printing
            </label>
            <label className="inline-flex items-center gap-2 text-sm text-zinc-700 dark:text-zinc-300 cursor-pointer">
              <input
                type="checkbox"
                checked={allowCopy}
                onChange={(e) => setAllowCopy(e.target.checked)}
                className="h-4 w-4 rounded border-zinc-300 text-indigo-600"
              />
              Allow copying text
            </label>
          </div>
        </div>
      )}

      {/* UNLOCK PDF */}
      {isUnlock && (
        <div className="max-w-lg space-y-3">
          <label htmlFor="unlock-pw" className="block text-sm font-medium text-zinc-900 dark:text-zinc-100">
            Authorized document password
          </label>
          <div className="relative">
            <input
              id="unlock-pw"
              type={showPassword ? 'text' : 'password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter password (leave blank if only owner-restricted)"
              className="w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3.5 py-2.5 pr-10 text-sm text-zinc-900 dark:text-zinc-100"
            />
            <button
              type="button"
              onClick={() => setShowPassword((s) => !s)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200"
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Password verification and decryption run strictly in your browser.
          </p>
        </div>
      )}

      {/* Submit / Progress / Result */}
      {processing ? (
        <ToolProcessingBar label="Applying changes locally in your browser..." progress={progress} />
      ) : output ? (
        <ToolResultPanel output={output} onReset={handleReset} />
      ) : (
        <div className="flex justify-end pt-2">
          <button
            type="button"
            onClick={() => void handleApply()}
            className="inline-flex items-center justify-center rounded-lg bg-indigo-600 px-6 py-2.5 text-sm font-medium text-white hover:bg-indigo-700 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
          >
            {isWatermark
              ? 'Apply Watermark'
              : isPageNumbers
              ? 'Add Page Numbers'
              : isProtect
              ? 'Encrypt & Protect PDF'
              : isUnlock
              ? 'Unlock PDF'
              : 'Save Edited PDF'}
          </button>
        </div>
      )}
    </div>
  );
}
