// Change Extractor — Parse unified diffs into structured changes

import type { FileChange, Hunk } from '../types.js';

/** Parse a unified diff string into FileChange objects */
export function parseDiff(diffContent: string): FileChange[] {
  const files: FileChange[] = [];
  const lines = diffContent.split('\n');
  let currentFile: FileChange | null = null;
  let currentHunk: Hunk | null = null;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;

    // New file diff header
    if (line.startsWith('diff --git') || line.startsWith('diff --combined')) {
      if (currentHunk && currentFile) {
        currentFile.hunks.push(currentHunk);
      }
      if (currentFile) {
        files.push(currentFile);
      }
      currentFile = { filePath: '', additions: [], deletions: [], hunks: [] };
      currentHunk = null;
      continue;
    }

    // File path from --- or +++ lines
    if (line.startsWith('+++ b/') && currentFile) {
      currentFile.filePath = line.slice(6);
      continue;
    }
    if (line.startsWith('+++ /dev/null') && currentFile) {
      // File deleted — path comes from ---
      continue;
    }
    if (line.startsWith('--- a/') && currentFile && !currentFile.filePath) {
      currentFile.filePath = line.slice(6);
      continue;
    }
    if (line.startsWith('--- ') || line.startsWith('+++ ')) {
      continue;
    }

    // Hunk header
    const hunkMatch = line.match(/^@@\s+-(\d+)(?:,(\d+))?\s+\+(\d+)(?:,(\d+))?\s+@@(.*)$/);
    if (hunkMatch && currentFile) {
      if (currentHunk) {
        currentFile.hunks.push(currentHunk);
      }
      currentHunk = {
        oldStart: parseInt(hunkMatch[1]!, 10),
        oldLines: parseInt(hunkMatch[2] ?? '1', 10),
        newStart: parseInt(hunkMatch[3]!, 10),
        newLines: parseInt(hunkMatch[4] ?? '1', 10),
        header: hunkMatch[5]?.trim() ?? '',
        additions: [],
        deletions: [],
        context: [],
      };
      continue;
    }

    // Diff content lines
    if (currentHunk) {
      if (line.startsWith('+')) {
        const content = line.slice(1);
        currentHunk.additions.push(content);
        if (currentFile) currentFile.additions.push(content);
      } else if (line.startsWith('-')) {
        const content = line.slice(1);
        currentHunk.deletions.push(content);
        if (currentFile) currentFile.deletions.push(content);
      } else if (line.startsWith(' ')) {
        currentHunk.context.push(line.slice(1));
      }
    }
  }

  // Push last hunk and file
  if (currentHunk && currentFile) {
    currentFile.hunks.push(currentHunk);
  }
  if (currentFile) {
    files.push(currentFile);
  }

  return files;
}

/** Extract meaningful code tokens from a set of lines */
export function extractCodeTokens(lines: string[]): string[] {
  const tokens = new Set<string>();
  for (const line of lines) {
    // Extract identifiers
    const matches = line.match(/[a-zA-Z_$][a-zA-Z0-9_$]*/g);
    if (matches) {
      for (const m of matches) {
        if (m.length > 2) {
          tokens.add(m.toLowerCase());
          // Also split camelCase
          const parts = m.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase().split(' ');
          for (const p of parts) {
            if (p.length > 2) tokens.add(p);
          }
        }
      }
    }
  }
  return [...tokens];
}

/** Detect if changes are purely formatting/whitespace */
export function isFormattingOnly(hunk: Hunk): boolean {
  const normalize = (s: string) => s.replace(/\s+/g, '').replace(/[;,]/g, '');
  const addNorm = hunk.additions.map(normalize).join('');
  const delNorm = hunk.deletions.map(normalize).join('');
  return addNorm === delNorm;
}

/** Detect if changes are import/require statements only */
export function isImportOnly(hunk: Hunk): boolean {
  const isImport = (line: string) => {
    const trimmed = line.trim();
    return trimmed.startsWith('import ') ||
      trimmed.startsWith('from ') ||
      trimmed.startsWith('require(') ||
      trimmed.match(/^(const|let|var)\s+.*=\s*require\(/) !== null ||
      trimmed.startsWith('export {') ||
      trimmed.startsWith('export type {');
  };

  const allAddsImport = hunk.additions.every(l => isImport(l) || l.trim() === '');
  const allDelsImport = hunk.deletions.every(l => isImport(l) || l.trim() === '');
  return (hunk.additions.length > 0 || hunk.deletions.length > 0) && allAddsImport && allDelsImport;
}
