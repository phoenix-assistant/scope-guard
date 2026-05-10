// Console Reporter

import type { ScopeReport, ClassifiedChange, ScopeSummary } from '../types.js';

const ICONS: Record<string, string> = {
  'in-scope': '✅',
  'adjacent': '⚠️',
  'corruption': '🚨',
  'pass': '✅',
  'warn': '⚠️',
  'fail': '❌',
};

/** Format a scope report for console output */
export function formatConsole(report: ScopeReport): string {
  const lines: string[] = [];

  lines.push('');
  lines.push('━━━ ScopeGuard Report ━━━');
  lines.push('');

  // Task summary
  lines.push(`📋 Task: ${report.task.description.slice(0, 100)}${report.task.description.length > 100 ? '...' : ''}`);
  lines.push(`🔑 Key tokens: ${report.task.tokens.slice(0, 10).join(', ')}`);
  if (report.task.filePatterns.length > 0) {
    lines.push(`📁 File patterns: ${report.task.filePatterns.slice(0, 5).join(', ')}`);
  }
  lines.push('');

  // Per-file results
  lines.push('── Changes ──');
  for (const change of report.changes) {
    const icon = ICONS[change.classification] ?? '?';
    lines.push(`${icon} ${change.filePath} — ${change.classification.toUpperCase()} (${(change.confidence * 100).toFixed(0)}%)`);
    lines.push(`   ${change.reason}`);

    // Show hunk details for corruptions
    if (change.classification === 'corruption') {
      for (const hunk of change.hunks) {
        if (hunk.classification === 'corruption') {
          lines.push(`   └─ L${hunk.hunk.newStart}: ${hunk.reason}`);
        }
      }
    }
  }
  lines.push('');

  // Summary
  lines.push('── Summary ──');
  lines.push(formatSummary(report.summary));

  // Drift
  if (report.drift) {
    lines.push('');
    lines.push('── Drift ──');
    lines.push(`Trend: ${report.drift.trend} (drift score: ${(report.drift.driftScore * 100).toFixed(0)}%)`);
    if (report.drift.commits.length > 1) {
      lines.push(`Tracked across ${report.drift.commits.length} commits`);
    }
  }

  lines.push('');
  return lines.join('\n');
}

function formatSummary(summary: ScopeSummary): string {
  const icon = ICONS[summary.verdict] ?? '?';
  return [
    `${icon} Verdict: ${summary.verdict.toUpperCase()}`,
    `   Total files: ${summary.totalChanges}`,
    `   ✅ In-scope: ${summary.inScope}`,
    `   ⚠️  Adjacent: ${summary.adjacent}`,
    `   🚨 Corruption: ${summary.corruption}`,
    `   Scope score: ${(summary.scopeScore * 100).toFixed(0)}%`,
  ].join('\n');
}

/** Format as GitHub Actions annotations */
export function formatAnnotations(report: ScopeReport): string {
  const lines: string[] = [];

  for (const change of report.changes) {
    if (change.classification === 'corruption') {
      for (const hunk of change.hunks) {
        if (hunk.classification === 'corruption') {
          lines.push(`::error file=${change.filePath},line=${hunk.hunk.newStart}::ScopeGuard: ${hunk.reason}`);
        }
      }
    } else if (change.classification === 'adjacent') {
      lines.push(`::warning file=${change.filePath}::ScopeGuard: ${change.reason}`);
    }
  }

  // Summary annotation
  const s = report.summary;
  if (s.verdict === 'fail') {
    lines.push(`::error::ScopeGuard: FAIL — ${s.corruption} file(s) modified outside task scope (score: ${(s.scopeScore * 100).toFixed(0)}%)`);
  } else if (s.verdict === 'warn') {
    lines.push(`::warning::ScopeGuard: WARN — ${s.corruption} file(s) may be outside task scope (score: ${(s.scopeScore * 100).toFixed(0)}%)`);
  }

  return lines.join('\n');
}
