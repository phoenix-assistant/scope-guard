import { describe, it, expect } from 'vitest';
import { createCommitScope, analyzeDrift, computeSummary } from '../src/classifiers/drift-tracker.js';
import type { ClassifiedChange, CommitScope } from '../src/types.js';

function makeChange(classification: 'in-scope' | 'adjacent' | 'corruption'): ClassifiedChange {
  return {
    filePath: `src/${classification}.ts`,
    classification,
    confidence: 0.8,
    reason: 'test',
    hunks: [],
  };
}

describe('createCommitScope', () => {
  it('counts classifications correctly', () => {
    const changes = [makeChange('in-scope'), makeChange('in-scope'), makeChange('corruption')];
    const scope = createCommitScope('abc123', 'test commit', changes);
    expect(scope.inScopeCount).toBe(2);
    expect(scope.corruptionCount).toBe(1);
    expect(scope.adjacentCount).toBe(0);
    expect(scope.hash).toBe('abc123');
  });

  it('calculates scope score', () => {
    const allGood = [makeChange('in-scope'), makeChange('in-scope')];
    const scope = createCommitScope('abc', 'test', allGood);
    expect(scope.scopeScore).toBe(1);

    const allBad = [makeChange('corruption'), makeChange('corruption')];
    const badScope = createCommitScope('def', 'test', allBad);
    expect(badScope.scopeScore).toBe(0);
  });

  it('handles empty changes', () => {
    const scope = createCommitScope('abc', 'test', []);
    expect(scope.scopeScore).toBe(1);
  });
});

describe('analyzeDrift', () => {
  it('returns stable for good commits', () => {
    const commits: CommitScope[] = [
      { hash: 'a', message: '', scopeScore: 0.9, corruptionCount: 0, adjacentCount: 1, inScopeCount: 5 },
      { hash: 'b', message: '', scopeScore: 0.85, corruptionCount: 0, adjacentCount: 2, inScopeCount: 4 },
    ];
    const drift = analyzeDrift(commits);
    expect(drift.trend).toBe('stable');
  });

  it('detects diverged pattern', () => {
    const commits: CommitScope[] = [
      { hash: 'a', message: '', scopeScore: 0.9, corruptionCount: 0, adjacentCount: 0, inScopeCount: 5 },
      { hash: 'b', message: '', scopeScore: 0.5, corruptionCount: 2, adjacentCount: 1, inScopeCount: 2 },
      { hash: 'c', message: '', scopeScore: 0.2, corruptionCount: 4, adjacentCount: 1, inScopeCount: 1 },
    ];
    const drift = analyzeDrift(commits);
    expect(['drifting', 'diverged']).toContain(drift.trend);
    expect(drift.driftScore).toBeGreaterThan(0.3);
  });

  it('handles empty commits', () => {
    const drift = analyzeDrift([]);
    expect(drift.trend).toBe('stable');
    expect(drift.driftScore).toBe(0);
  });

  it('handles single commit', () => {
    const drift = analyzeDrift([
      { hash: 'a', message: '', scopeScore: 0.8, corruptionCount: 1, adjacentCount: 0, inScopeCount: 4 },
    ]);
    expect(drift.commits).toHaveLength(1);
  });
});

describe('computeSummary', () => {
  it('computes pass verdict with no corruption', () => {
    const changes = [makeChange('in-scope'), makeChange('adjacent')];
    const summary = computeSummary(changes);
    expect(summary.verdict).toBe('pass');
    expect(summary.corruption).toBe(0);
    expect(summary.inScope).toBe(1);
    expect(summary.adjacent).toBe(1);
  });

  it('computes fail verdict with high corruption', () => {
    const changes = [makeChange('corruption'), makeChange('corruption'), makeChange('in-scope')];
    const summary = computeSummary(changes);
    expect(summary.verdict).toBe('fail');
    expect(summary.corruption).toBe(2);
  });

  it('computes warn verdict with low corruption', () => {
    const changes = [
      makeChange('in-scope'), makeChange('in-scope'), makeChange('in-scope'),
      makeChange('in-scope'), makeChange('in-scope'), makeChange('corruption'),
    ];
    const summary = computeSummary(changes);
    expect(summary.verdict).toBe('warn');
  });

  it('handles empty changes', () => {
    const summary = computeSummary([]);
    expect(summary.totalChanges).toBe(0);
    expect(summary.scopeScore).toBe(1);
    expect(summary.verdict).toBe('pass');
  });
});
