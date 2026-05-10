// Drift Tracker — Session-level scope creep detection

import type { DriftReport, CommitScope, ClassifiedChange, ScopeSummary } from '../types.js';

/** Create a CommitScope entry from classified changes */
export function createCommitScope(
  hash: string,
  message: string,
  changes: ClassifiedChange[],
  timestamp?: string,
): CommitScope {
  let inScope = 0;
  let adjacent = 0;
  let corruption = 0;

  for (const change of changes) {
    switch (change.classification) {
      case 'in-scope': inScope++; break;
      case 'adjacent': adjacent++; break;
      case 'corruption': corruption++; break;
    }
  }

  const total = inScope + adjacent + corruption;
  const scopeScore = total > 0 ? (inScope + adjacent * 0.5) / total : 1;

  return { hash, message, timestamp, scopeScore, corruptionCount: corruption, adjacentCount: adjacent, inScopeCount: inScope };
}

/** Analyze drift across multiple commits */
export function analyzeDrift(commits: CommitScope[]): DriftReport {
  if (commits.length === 0) {
    return { commits: [], driftScore: 0, trend: 'stable' };
  }

  if (commits.length === 1) {
    const c = commits[0]!;
    return {
      commits,
      driftScore: 1 - c.scopeScore,
      trend: c.scopeScore > 0.7 ? 'stable' : c.scopeScore > 0.4 ? 'drifting' : 'diverged',
    };
  }

  // Calculate drift as the trend of scope scores
  const scores = commits.map(c => c.scopeScore);
  const recentScores = scores.slice(-3);
  const earlyScores = scores.slice(0, Math.max(1, Math.floor(scores.length / 2)));

  const recentAvg = recentScores.reduce((a, b) => a + b, 0) / recentScores.length;
  const earlyAvg = earlyScores.reduce((a, b) => a + b, 0) / earlyScores.length;

  const driftScore = Math.max(0, Math.min(1, 1 - recentAvg + (earlyAvg - recentAvg) * 0.5));

  let trend: 'stable' | 'drifting' | 'diverged';
  if (driftScore < 0.2) trend = 'stable';
  else if (driftScore < 0.5) trend = 'drifting';
  else trend = 'diverged';

  return { commits, driftScore, trend };
}

/** Compute summary from classified changes */
export function computeSummary(changes: ClassifiedChange[]): ScopeSummary {
  let inScope = 0;
  let adjacent = 0;
  let corruption = 0;

  for (const change of changes) {
    switch (change.classification) {
      case 'in-scope': inScope++; break;
      case 'adjacent': adjacent++; break;
      case 'corruption': corruption++; break;
    }
  }

  const total = inScope + adjacent + corruption;
  const scopeScore = total > 0 ? (inScope + adjacent * 0.5) / total : 1;

  let verdict: 'pass' | 'warn' | 'fail';
  if (corruption === 0) verdict = 'pass';
  else if (corruption <= total * 0.2) verdict = 'warn';
  else verdict = 'fail';

  return { totalChanges: total, inScope, adjacent, corruption, scopeScore, verdict };
}
