// Main API — checkScope

import type { ScopeCheckOptions, ScopeReport } from './types.js';
import { parseTask } from './parsers/scope-parser.js';
import { parseDiff } from './parsers/change-extractor.js';
import { classifyChanges } from './classifiers/scope-classifier.js';
import { computeSummary, createCommitScope, analyzeDrift } from './classifiers/drift-tracker.js';

export { parseTask, parseCommitMessage, parsePRDescription } from './parsers/scope-parser.js';
export { parseDiff, extractCodeTokens, isFormattingOnly, isImportOnly } from './parsers/change-extractor.js';
export { classifyChanges, classifyFile } from './classifiers/scope-classifier.js';
export { computeSummary, createCommitScope, analyzeDrift } from './classifiers/drift-tracker.js';
export { formatConsole, formatAnnotations } from './reporters/console-reporter.js';
export { generateSarif } from './reporters/sarif-reporter.js';
export type * from './types.js';

/** Main entry point — check scope of a diff against a task */
export function checkScope(options: ScopeCheckOptions): ScopeReport {
  const task = parseTask(options.task);
  const files = parseDiff(options.diff);
  const changes = classifyChanges(
    files,
    task,
    options.corruptionThreshold ?? 0.1,
    options.adjacentThreshold ?? 0.2,
  );
  const summary = computeSummary(changes);

  let drift;
  if (options.trackDrift) {
    const currentCommit = createCommitScope('HEAD', options.task, changes);
    const allCommits = [...(options.previousCommits ?? []), currentCommit];
    drift = analyzeDrift(allCommits);
  }

  return { task, changes, summary, drift };
}
