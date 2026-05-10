import { describe, it, expect } from 'vitest';
import { checkScope } from '../src/index.js';

const CLEAN_DIFF = `diff --git a/src/auth/login.ts b/src/auth/login.ts
--- a/src/auth/login.ts
+++ b/src/auth/login.ts
@@ -10,6 +10,10 @@
 export function handleLogin(username: string, password: string) {
   const hashedPassword = hash(password);
+  if (!username || !password) {
+    throw new Error('Username and password are required');
+  }
+  const token = generateJWT(username);
   return validateCredentials(username, hashedPassword);
 }`;

const CORRUPT_DIFF = `diff --git a/src/auth/login.ts b/src/auth/login.ts
--- a/src/auth/login.ts
+++ b/src/auth/login.ts
@@ -10,6 +10,10 @@
 export function handleLogin(username: string, password: string) {
+  // validation
   return validateCredentials(username, hash(password));
 }
diff --git a/src/billing/invoice.ts b/src/billing/invoice.ts
--- a/src/billing/invoice.ts
+++ b/src/billing/invoice.ts
@@ -1,5 +1,8 @@
-export function calculateTotal(items: Item[]) {
-  return items.reduce((sum, i) => sum + i.price, 0);
+export function calculateTotal(items: Item[]): number {
+  const subtotal = items.reduce((sum, i) => sum + i.price, 0);
+  const tax = subtotal * 0.08;
+  return subtotal + tax;
 }
diff --git a/src/ui/theme.css b/src/ui/theme.css
--- a/src/ui/theme.css
+++ b/src/ui/theme.css
@@ -1,3 +1,3 @@
-.header { color: blue; }
+.header { color: red; }
 .footer { color: gray; }`;

describe('checkScope (integration)', () => {
  it('passes clean in-scope changes', () => {
    const report = checkScope({
      task: 'Add input validation and JWT token to handleLogin',
      diff: CLEAN_DIFF,
    });
    expect(report.summary.verdict).toBe('pass');
    expect(report.summary.corruption).toBe(0);
  });

  it('detects out-of-scope corruption', () => {
    const report = checkScope({
      task: 'Add input validation to login handler',
      diff: CORRUPT_DIFF,
    });
    // billing and theme changes should be flagged
    expect(report.summary.corruption).toBeGreaterThan(0);
    const billingChange = report.changes.find(c => c.filePath.includes('billing'));
    expect(billingChange?.classification).toBe('corruption');
    const themeChange = report.changes.find(c => c.filePath.includes('theme'));
    expect(themeChange?.classification).toBe('corruption');
  });

  it('includes task spec in report', () => {
    const report = checkScope({ task: 'Fix authentication bug', diff: CLEAN_DIFF });
    expect(report.task.description).toBe('Fix authentication bug');
    expect(report.task.tokens.length).toBeGreaterThan(0);
  });

  it('tracks drift when enabled', () => {
    const report = checkScope({
      task: 'Fix login',
      diff: CLEAN_DIFF,
      trackDrift: true,
    });
    expect(report.drift).toBeDefined();
    expect(report.drift!.commits).toHaveLength(1);
  });

  it('tracks drift with previous commits', () => {
    const report = checkScope({
      task: 'Fix login',
      diff: CLEAN_DIFF,
      trackDrift: true,
      previousCommits: [
        { hash: 'prev1', message: 'earlier', scopeScore: 0.9, corruptionCount: 0, adjacentCount: 1, inScopeCount: 5 },
      ],
    });
    expect(report.drift!.commits).toHaveLength(2);
  });

  it('respects custom thresholds', () => {
    const strict = checkScope({
      task: 'Fix login',
      diff: CORRUPT_DIFF,
      corruptionThreshold: 0.5,
      adjacentThreshold: 0.9,
    });
    // Stricter thresholds = more corruption
    expect(strict.summary.corruption).toBeGreaterThanOrEqual(1);
  });

  it('handles empty diff', () => {
    const report = checkScope({ task: 'Fix something', diff: '' });
    expect(report.changes).toHaveLength(0);
    expect(report.summary.verdict).toBe('pass');
  });

  it('scope score is between 0 and 1', () => {
    const report = checkScope({ task: 'Fix login', diff: CORRUPT_DIFF });
    expect(report.summary.scopeScore).toBeGreaterThanOrEqual(0);
    expect(report.summary.scopeScore).toBeLessThanOrEqual(1);
  });
});
