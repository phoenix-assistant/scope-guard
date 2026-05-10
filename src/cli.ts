#!/usr/bin/env node
// ScopeGuard CLI

import { readFileSync } from 'node:fs';
import { checkScope } from './index.js';
import { formatConsole, formatAnnotations } from './reporters/console-reporter.js';
import { generateSarif } from './reporters/sarif-reporter.js';

function usage(): never {
  console.log(`
ScopeGuard — Delegation Corruption Detector

Usage:
  scopeguard check --task "description" [--diff <file>] [--format console|sarif|annotations]
  scopeguard check --task "description" < git diff output
  git diff | scopeguard check --task "description"

Options:
  --task, -t          Task description (required)
  --diff, -d          Path to diff file (reads stdin if omitted)
  --format, -f        Output format: console (default), sarif, annotations
  --corruption-threshold  Score below which changes are corruption (default: 0.15)
  --adjacent-threshold    Score above which changes are in-scope (default: 0.35)
  --track-drift       Enable drift tracking
  --strict            Exit code 1 on any corruption (default: only on fail verdict)
  --help, -h          Show this help

Examples:
  git diff HEAD~1 | scopeguard check -t "Add user authentication"
  scopeguard check -t "Fix login bug" -d changes.diff -f sarif > report.sarif
  scopeguard check -t "Refactor database layer" --strict
`);
  process.exit(0);
}

function parseArgs(args: string[]): {
  task: string;
  diffFile?: string;
  format: string;
  corruptionThreshold: number;
  adjacentThreshold: number;
  trackDrift: boolean;
  strict: boolean;
} {
  let task = '';
  let diffFile: string | undefined;
  let format = 'console';
  let corruptionThreshold = 0.15;
  let adjacentThreshold = 0.35;
  let trackDrift = false;
  let strict = false;

  for (let i = 0; i < args.length; i++) {
    const arg = args[i]!;
    switch (arg) {
      case 'check':
        break;
      case '--task': case '-t':
        task = args[++i] ?? '';
        break;
      case '--diff': case '-d':
        diffFile = args[++i];
        break;
      case '--format': case '-f':
        format = args[++i] ?? 'console';
        break;
      case '--corruption-threshold':
        corruptionThreshold = parseFloat(args[++i] ?? '0.15');
        break;
      case '--adjacent-threshold':
        adjacentThreshold = parseFloat(args[++i] ?? '0.35');
        break;
      case '--track-drift':
        trackDrift = true;
        break;
      case '--strict':
        strict = true;
        break;
      case '--help': case '-h':
        usage();
        break;
    }
  }

  if (!task) {
    console.error('Error: --task is required');
    process.exit(1);
  }

  return { task, diffFile, format, corruptionThreshold, adjacentThreshold, trackDrift, strict };
}

function readStdin(): Promise<string> {
  return new Promise((resolve, reject) => {
    if (process.stdin.isTTY) {
      resolve('');
      return;
    }
    const chunks: Buffer[] = [];
    process.stdin.on('data', (chunk: Buffer) => chunks.push(chunk));
    process.stdin.on('end', () => resolve(Buffer.concat(chunks).toString('utf-8')));
    process.stdin.on('error', reject);
  });
}

async function main() {
  const args = process.argv.slice(2);

  if (args.length === 0 || args.includes('--help') || args.includes('-h')) {
    usage();
  }

  const opts = parseArgs(args);

  // Read diff
  let diff: string;
  if (opts.diffFile) {
    diff = readFileSync(opts.diffFile, 'utf-8');
  } else {
    diff = await readStdin();
    if (!diff) {
      console.error('Error: No diff provided. Use --diff <file> or pipe from git diff.');
      process.exit(1);
    }
  }

  const report = checkScope({
    task: opts.task,
    diff,
    corruptionThreshold: opts.corruptionThreshold,
    adjacentThreshold: opts.adjacentThreshold,
    trackDrift: opts.trackDrift,
  });

  // Output
  switch (opts.format) {
    case 'sarif':
      console.log(JSON.stringify(generateSarif(report), null, 2));
      break;
    case 'annotations':
      console.log(formatAnnotations(report));
      break;
    case 'console':
    default:
      console.log(formatConsole(report));
      break;
  }

  // Exit code
  if (opts.strict && report.summary.corruption > 0) {
    process.exit(1);
  } else if (report.summary.verdict === 'fail') {
    process.exit(1);
  }
}

main().catch(err => {
  console.error('ScopeGuard error:', err);
  process.exit(2);
});
