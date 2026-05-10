// Types for ScopeGuard

/** Classification of a code change relative to the task scope */
export type ScopeClass = 'in-scope' | 'adjacent' | 'corruption';

/** A single file-level change extracted from a diff */
export interface FileChange {
  filePath: string;
  additions: string[];
  deletions: string[];
  hunks: Hunk[];
}

/** A hunk from a unified diff */
export interface Hunk {
  oldStart: number;
  oldLines: number;
  newStart: number;
  newLines: number;
  header: string;
  additions: string[];
  deletions: string[];
  context: string[];
}

/** A classified change with scope determination */
export interface ClassifiedChange {
  filePath: string;
  classification: ScopeClass;
  confidence: number; // 0-1
  reason: string;
  hunks: ClassifiedHunk[];
}

/** A hunk with its classification */
export interface ClassifiedHunk {
  hunk: Hunk;
  classification: ScopeClass;
  confidence: number;
  reason: string;
  relevantTokens: string[];
}

/** Task description parsed from various sources */
export interface TaskSpec {
  description: string;
  tokens: string[];
  filePatterns: string[];
  identifiers: string[];
}

/** Drift tracking across multiple commits */
export interface DriftReport {
  commits: CommitScope[];
  driftScore: number; // 0-1, higher = more drift
  trend: 'stable' | 'drifting' | 'diverged';
}

export interface CommitScope {
  hash: string;
  message: string;
  timestamp?: string;
  scopeScore: number;
  corruptionCount: number;
  adjacentCount: number;
  inScopeCount: number;
}

/** Full scope check result */
export interface ScopeReport {
  task: TaskSpec;
  changes: ClassifiedChange[];
  summary: ScopeSummary;
  drift?: DriftReport;
}

export interface ScopeSummary {
  totalChanges: number;
  inScope: number;
  adjacent: number;
  corruption: number;
  scopeScore: number; // 0-1, higher = better
  verdict: 'pass' | 'warn' | 'fail';
}

/** SARIF types (subset) */
export interface SarifLog {
  $schema: string;
  version: string;
  runs: SarifRun[];
}

export interface SarifRun {
  tool: { driver: { name: string; version: string; informationUri: string; rules: SarifRule[] } };
  results: SarifResult[];
}

export interface SarifRule {
  id: string;
  name: string;
  shortDescription: { text: string };
  defaultConfiguration: { level: string };
}

export interface SarifResult {
  ruleId: string;
  level: string;
  message: { text: string };
  locations: { physicalLocation: { artifactLocation: { uri: string }; region?: { startLine: number } } }[];
}

/** Options for scope checking */
export interface ScopeCheckOptions {
  /** Task description */
  task: string;
  /** Unified diff content */
  diff: string;
  /** Threshold for corruption (0-1, default 0.3) */
  corruptionThreshold?: number;
  /** Threshold for adjacent (0-1, default 0.6) */
  adjacentThreshold?: number;
  /** Enable drift tracking with commit history */
  trackDrift?: boolean;
  /** Previous commit data for drift tracking */
  previousCommits?: CommitScope[];
}
