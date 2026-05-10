import { describe, it, expect } from 'vitest';
import { parseDiff, extractCodeTokens, isFormattingOnly, isImportOnly } from '../src/parsers/change-extractor.js';
import type { Hunk } from '../src/types.js';

const SAMPLE_DIFF = `diff --git a/src/auth/login.ts b/src/auth/login.ts
--- a/src/auth/login.ts
+++ b/src/auth/login.ts
@@ -10,6 +10,12 @@ import { hash } from '../utils/hash';
 
 export function handleLogin(username: string, password: string) {
   const hashedPassword = hash(password);
+  if (!username || !password) {
+    throw new Error('Username and password are required');
+  }
+  const token = generateJWT(username);
+  return { success: true, token };
+}
   return validateCredentials(username, hashedPassword);
 }
 
diff --git a/src/utils/format.ts b/src/utils/format.ts
--- a/src/utils/format.ts
+++ b/src/utils/format.ts
@@ -1,5 +1,5 @@
-export function formatDate(date: Date) {
-  return date.toISOString();
+export function formatDate(date: Date): string {
+  return date.toLocaleDateString('en-US');
 }
`;

describe('parseDiff', () => {
  it('parses multiple files from unified diff', () => {
    const files = parseDiff(SAMPLE_DIFF);
    expect(files).toHaveLength(2);
    expect(files[0]!.filePath).toBe('src/auth/login.ts');
    expect(files[1]!.filePath).toBe('src/utils/format.ts');
  });

  it('extracts hunks correctly', () => {
    const files = parseDiff(SAMPLE_DIFF);
    expect(files[0]!.hunks).toHaveLength(1);
    expect(files[0]!.hunks[0]!.additions.length).toBeGreaterThan(0);
  });

  it('captures additions and deletions', () => {
    const files = parseDiff(SAMPLE_DIFF);
    const authFile = files[0]!;
    expect(authFile.additions.length).toBe(6);
    expect(authFile.deletions.length).toBe(0);

    const formatFile = files[1]!;
    expect(formatFile.additions.length).toBe(2);
    expect(formatFile.deletions.length).toBe(2);
  });

  it('handles empty diff', () => {
    expect(parseDiff('')).toEqual([]);
  });

  it('parses hunk headers', () => {
    const files = parseDiff(SAMPLE_DIFF);
    const hunk = files[0]!.hunks[0]!;
    expect(hunk.oldStart).toBe(10);
    expect(hunk.newStart).toBe(10);
  });

  it('handles new file diff', () => {
    const newFileDiff = `diff --git a/src/new.ts b/src/new.ts
--- /dev/null
+++ b/src/new.ts
@@ -0,0 +1,3 @@
+export function newFunction() {
+  return true;
+}`;
    const files = parseDiff(newFileDiff);
    expect(files).toHaveLength(1);
    expect(files[0]!.filePath).toBe('src/new.ts');
    expect(files[0]!.additions).toHaveLength(3);
  });
});

describe('extractCodeTokens', () => {
  it('extracts identifiers from code lines', () => {
    const tokens = extractCodeTokens(['const handleLogin = (username: string) => {']);
    expect(tokens).toContain('handlelogin');
    expect(tokens).toContain('username');
    expect(tokens).toContain('string');
  });

  it('splits camelCase tokens', () => {
    const tokens = extractCodeTokens(['handleUserLogin()']);
    expect(tokens).toContain('handle');
    expect(tokens).toContain('user');
    expect(tokens).toContain('login');
  });

  it('handles empty input', () => {
    expect(extractCodeTokens([])).toEqual([]);
  });
});

describe('isFormattingOnly', () => {
  it('detects whitespace-only changes', () => {
    const hunk: Hunk = {
      oldStart: 1, oldLines: 1, newStart: 1, newLines: 1,
      header: '', context: [],
      additions: ['  const x = 1;'],
      deletions: ['const x = 1;'],
    };
    expect(isFormattingOnly(hunk)).toBe(true);
  });

  it('detects real changes', () => {
    const hunk: Hunk = {
      oldStart: 1, oldLines: 1, newStart: 1, newLines: 1,
      header: '', context: [],
      additions: ['const x = 2;'],
      deletions: ['const x = 1;'],
    };
    expect(isFormattingOnly(hunk)).toBe(false);
  });
});

describe('isImportOnly', () => {
  it('detects import-only hunks', () => {
    const hunk: Hunk = {
      oldStart: 1, oldLines: 1, newStart: 1, newLines: 2,
      header: '', context: [],
      additions: ["import { foo } from './foo';", "import { bar } from './bar';"],
      deletions: ["import { foo } from './foo';"],
    };
    expect(isImportOnly(hunk)).toBe(true);
  });

  it('rejects non-import hunks', () => {
    const hunk: Hunk = {
      oldStart: 1, oldLines: 1, newStart: 1, newLines: 1,
      header: '', context: [],
      additions: ['const x = 1;'],
      deletions: [],
    };
    expect(isImportOnly(hunk)).toBe(false);
  });
});
