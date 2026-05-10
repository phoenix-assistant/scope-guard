import { describe, it, expect } from 'vitest';
import { classifyChanges, classifyFile } from '../src/classifiers/scope-classifier.js';
import { parseTask } from '../src/parsers/scope-parser.js';
import { parseDiff } from '../src/parsers/change-extractor.js';

const AUTH_DIFF = `diff --git a/src/auth/login.ts b/src/auth/login.ts
--- a/src/auth/login.ts
+++ b/src/auth/login.ts
@@ -10,6 +10,10 @@ import { hash } from '../utils/hash';
 export function handleLogin(username: string, password: string) {
   const hashedPassword = hash(password);
+  if (!username || !password) {
+    throw new Error('Username and password are required');
+  }
+  const token = generateJWT(username);
   return validateCredentials(username, hashedPassword);
 }`;

const UNRELATED_DIFF = `diff --git a/src/utils/format.ts b/src/utils/format.ts
--- a/src/utils/format.ts
+++ b/src/utils/format.ts
@@ -1,5 +1,5 @@
-export function formatDate(date: Date) {
-  return date.toISOString();
+export function formatDate(date: Date): string {
+  return date.toLocaleDateString('en-US');
 }`;

const CONFIG_DIFF = `diff --git a/package.json b/package.json
--- a/package.json
+++ b/package.json
@@ -10,6 +10,7 @@
   "dependencies": {
     "express": "^4.18.0",
+    "jsonwebtoken": "^9.0.0",
     "pg": "^8.11.0"
   }`;

describe('classifyFile', () => {
  it('classifies in-scope changes correctly', () => {
    const task = parseTask('Add input validation and JWT token generation to handleLogin');
    const files = parseDiff(AUTH_DIFF);
    const result = classifyFile(files[0]!, task);
    expect(result.classification).toBe('in-scope');
  });

  it('classifies unrelated changes as corruption', () => {
    const task = parseTask('Add input validation to handleLogin authentication');
    const files = parseDiff(UNRELATED_DIFF);
    const result = classifyFile(files[0]!, task);
    expect(result.classification).toBe('corruption');
  });

  it('classifies config files as adjacent', () => {
    const task = parseTask('Add JWT authentication');
    const files = parseDiff(CONFIG_DIFF);
    const result = classifyFile(files[0]!, task);
    expect(result.classification).toBe('adjacent');
  });
});

describe('classifyChanges', () => {
  it('classifies multiple files', () => {
    const task = parseTask('Add JWT token validation to login handler');
    const combinedDiff = AUTH_DIFF + '\n' + UNRELATED_DIFF + '\n' + CONFIG_DIFF;
    const files = parseDiff(combinedDiff);
    const results = classifyChanges(files, task);

    expect(results).toHaveLength(3);
    // Auth file should be in-scope
    const authResult = results.find(r => r.filePath.includes('login'));
    expect(authResult?.classification).toBe('in-scope');
    // Config should be adjacent
    const configResult = results.find(r => r.filePath.includes('package.json'));
    expect(configResult?.classification).toBe('adjacent');
  });

  it('handles empty file list', () => {
    const task = parseTask('Some task');
    expect(classifyChanges([], task)).toEqual([]);
  });

  it('respects custom thresholds', () => {
    const task = parseTask('Fix login');
    const files = parseDiff(AUTH_DIFF);
    // Very high threshold = harder to be in-scope
    const strict = classifyFile(files[0]!, task, 0.5, 0.9);
    // Very low threshold = easier to be in-scope
    const lenient = classifyFile(files[0]!, task, 0.01, 0.05);
    // Lenient should be more favorable
    expect(['in-scope', 'adjacent']).toContain(lenient.classification);
  });
});
