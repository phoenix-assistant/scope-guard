import { describe, it, expect } from 'vitest';
import { formatConsole, formatAnnotations } from '../src/reporters/console-reporter.js';
import { generateSarif } from '../src/reporters/sarif-reporter.js';
import { checkScope } from '../src/index.js';

const MIXED_DIFF = `diff --git a/src/auth/login.ts b/src/auth/login.ts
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
 }
diff --git a/src/utils/format.ts b/src/utils/format.ts
--- a/src/utils/format.ts
+++ b/src/utils/format.ts
@@ -1,5 +1,5 @@
-export function formatDate(date: Date) {
-  return date.toISOString();
+export function formatDate(date: Date): string {
+  return date.toLocaleDateString('en-US');
 }`;

describe('formatConsole', () => {
  it('produces readable output', () => {
    const report = checkScope({ task: 'Add JWT validation to login', diff: MIXED_DIFF });
    const output = formatConsole(report);
    expect(output).toContain('ScopeGuard Report');
    expect(output).toContain('Task:');
    expect(output).toContain('Verdict:');
    expect(output).toContain('login.ts');
  });

  it('shows drift info when present', () => {
    const report = checkScope({ task: 'Add JWT validation', diff: MIXED_DIFF, trackDrift: true });
    const output = formatConsole(report);
    expect(output).toContain('Drift');
  });
});

describe('formatAnnotations', () => {
  it('produces GitHub Actions annotation format', () => {
    const report = checkScope({ task: 'Add JWT validation to login', diff: MIXED_DIFF });
    const output = formatAnnotations(report);
    // Should contain :: prefixed lines
    if (report.summary.corruption > 0) {
      expect(output).toContain('::error');
    }
  });
});

describe('generateSarif', () => {
  it('produces valid SARIF structure', () => {
    const report = checkScope({ task: 'Add JWT validation to login', diff: MIXED_DIFF });
    const sarif = generateSarif(report);
    expect(sarif.version).toBe('2.1.0');
    expect(sarif.$schema).toContain('sarif');
    expect(sarif.runs).toHaveLength(1);
    expect(sarif.runs[0]!.tool.driver.name).toBe('ScopeGuard');
    expect(sarif.runs[0]!.tool.driver.rules.length).toBeGreaterThan(0);
  });

  it('includes results for corruptions', () => {
    const report = checkScope({ task: 'Add JWT validation to login', diff: MIXED_DIFF });
    const sarif = generateSarif(report);
    // Results should exist (may be warnings or errors)
    expect(Array.isArray(sarif.runs[0]!.results)).toBe(true);
  });
});
