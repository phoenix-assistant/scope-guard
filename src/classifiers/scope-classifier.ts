// Scope Classifier — Map changes to task requirements

import type {
  TaskSpec, FileChange, ClassifiedChange, ClassifiedHunk,
  ScopeClass, Hunk,
} from '../types.js';
import { extractCodeTokens, isFormattingOnly, isImportOnly } from '../parsers/change-extractor.js';

/** Compute TF-IDF-like similarity between two token sets */
function tokenSimilarity(taskTokens: string[], changeTokens: string[]): number {
  if (taskTokens.length === 0 || changeTokens.length === 0) return 0;

  const taskSet = new Set(taskTokens);
  const changeSet = new Set(changeTokens);

  let overlap = 0;
  for (const token of changeSet) {
    if (taskSet.has(token)) overlap++;
  }

  // Jaccard-like but weighted toward task coverage
  const taskCoverage = overlap / taskSet.size;
  const changeCoverage = overlap / changeSet.size;

  // Weighted average favoring task coverage
  return taskCoverage * 0.6 + changeCoverage * 0.4;
}

/** Check if a file path matches task file patterns */
function filePathRelevance(filePath: string, task: TaskSpec): number {
  if (task.filePatterns.length === 0) return 0.1; // neutral if no patterns specified

  const normalizedPath = filePath.toLowerCase();
  let maxScore = 0;

  for (const pattern of task.filePatterns) {
    const normalizedPattern = pattern.toLowerCase();
    if (normalizedPath === normalizedPattern) {
      maxScore = Math.max(maxScore, 1.0);
    } else if (normalizedPath.includes(normalizedPattern) || normalizedPattern.includes(normalizedPath)) {
      maxScore = Math.max(maxScore, 0.7);
    } else {
      // Check directory overlap
      const pathParts = normalizedPath.split('/');
      const patternParts = normalizedPattern.split('/');
      const commonParts = pathParts.filter(p => patternParts.includes(p));
      if (commonParts.length > 0) {
        maxScore = Math.max(maxScore, commonParts.length / Math.max(pathParts.length, patternParts.length) * 0.5);
      }
    }
  }

  return maxScore;
}

/** Check if identifiers in the change match task identifiers */
function identifierRelevance(changeTokens: string[], task: TaskSpec): number {
  if (task.identifiers.length === 0) return 0;

  const taskIds = new Set(task.identifiers.map(id => id.toLowerCase()));
  let matches = 0;

  for (const token of changeTokens) {
    if (taskIds.has(token)) matches++;
  }

  return matches > 0 ? Math.min(matches / taskIds.size, 1.0) : 0;
}

/** Adjacent change patterns (reasonable side-effects) */
const ADJACENT_PATTERNS = [
  /package\.json$/,
  /package-lock\.json$/,
  /yarn\.lock$/,
  /pnpm-lock\.yaml$/,
  /tsconfig.*\.json$/,
  /\.eslintrc/,
  /\.prettierrc/,
  /\.gitignore$/,
  /\.env\.example$/,
];

function isAdjacentFile(filePath: string): boolean {
  return ADJACENT_PATTERNS.some(p => p.test(filePath));
}

/** Classify a single hunk */
function classifyHunk(
  hunk: Hunk,
  task: TaskSpec,
  filePath: string,
  corruptionThreshold: number,
  adjacentThreshold: number,
): ClassifiedHunk {
  // Formatting-only changes are always adjacent
  if (isFormattingOnly(hunk)) {
    return {
      hunk,
      classification: 'adjacent',
      confidence: 0.95,
      reason: 'Formatting/whitespace-only change',
      relevantTokens: [],
    };
  }

  // Import-only changes are adjacent
  if (isImportOnly(hunk)) {
    return {
      hunk,
      classification: 'adjacent',
      confidence: 0.9,
      reason: 'Import/export statement change (likely dependency of in-scope work)',
      relevantTokens: [],
    };
  }

  const changeTokens = extractCodeTokens([...hunk.additions, ...hunk.deletions]);
  const contextTokens = extractCodeTokens(hunk.context);
  const allTokens = [...new Set([...changeTokens, ...contextTokens])];

  // Compute relevance scores
  const tokenScore = tokenSimilarity(task.tokens, changeTokens);
  const idScore = identifierRelevance(allTokens, task);
  const fileScore = filePathRelevance(filePath, task);

  // Weighted composite score
  const score = tokenScore * 0.4 + idScore * 0.3 + fileScore * 0.3;

  // Find matching tokens for explanation
  const taskTokenSet = new Set(task.tokens);
  const relevantTokens = changeTokens.filter(t => taskTokenSet.has(t));

  let classification: ScopeClass;
  let reason: string;

  if (score >= adjacentThreshold) {
    classification = 'in-scope';
    reason = `High relevance (${(score * 100).toFixed(0)}%) — tokens: ${relevantTokens.slice(0, 5).join(', ') || 'file pattern match'}`;
  } else if (score >= corruptionThreshold) {
    classification = 'adjacent';
    reason = `Moderate relevance (${(score * 100).toFixed(0)}%) — possibly related side-effect`;
  } else {
    classification = 'corruption';
    reason = `Low relevance (${(score * 100).toFixed(0)}%) — no clear connection to task scope`;
  }

  return {
    hunk,
    classification,
    confidence: Math.min(0.5 + Math.abs(score - adjacentThreshold) * 2, 0.95),
    reason,
    relevantTokens,
  };
}

/** Classify all changes in a file */
export function classifyFile(
  file: FileChange,
  task: TaskSpec,
  corruptionThreshold = 0.1,
  adjacentThreshold = 0.2,
): ClassifiedChange {
  // Config/meta files are adjacent by default
  if (isAdjacentFile(file.filePath)) {
    return {
      filePath: file.filePath,
      classification: 'adjacent',
      confidence: 0.85,
      reason: 'Configuration/meta file (common side-effect of code changes)',
      hunks: file.hunks.map(h => ({
        hunk: h,
        classification: 'adjacent' as ScopeClass,
        confidence: 0.85,
        reason: 'Configuration file',
        relevantTokens: [],
      })),
    };
  }

  const classifiedHunks = file.hunks.map(h =>
    classifyHunk(h, task, file.filePath, corruptionThreshold, adjacentThreshold)
  );

  // File-level classification = worst hunk classification
  const hasCorruption = classifiedHunks.some(h => h.classification === 'corruption');
  const hasInScope = classifiedHunks.some(h => h.classification === 'in-scope');
  const allAdjacent = classifiedHunks.every(h => h.classification === 'adjacent');

  let classification: ScopeClass;
  let reason: string;

  if (hasCorruption) {
    classification = 'corruption';
    const corruptHunks = classifiedHunks.filter(h => h.classification === 'corruption');
    reason = `${corruptHunks.length} hunk(s) outside task scope`;
  } else if (allAdjacent) {
    classification = 'adjacent';
    reason = 'All changes are adjacent/side-effects';
  } else {
    classification = 'in-scope';
    reason = hasInScope ? 'Contains in-scope changes' : 'Changes align with task';
  }

  const avgConfidence = classifiedHunks.reduce((sum, h) => sum + h.confidence, 0) / classifiedHunks.length;

  return {
    filePath: file.filePath,
    classification,
    confidence: avgConfidence,
    reason,
    hunks: classifiedHunks,
  };
}

/** Classify all file changes against a task */
export function classifyChanges(
  files: FileChange[],
  task: TaskSpec,
  corruptionThreshold = 0.1,
  adjacentThreshold = 0.2,
): ClassifiedChange[] {
  return files.map(f => classifyFile(f, task, corruptionThreshold, adjacentThreshold));
}
