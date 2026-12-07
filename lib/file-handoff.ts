'use client';

// In-memory client handoff so files dropped on the homepage transfer directly into any tool page
let pendingFiles: File[] = [];

export function setHandoffFiles(files: File[]): void {
  pendingFiles = [...files];
}

export function consumeHandoffFiles(): File[] {
  const files = pendingFiles;
  pendingFiles = [];
  return files;
}

export function peekHandoffFiles(): File[] {
  return pendingFiles;
}
