// Scope Parser — Extract task intent from descriptions, commit messages, PR bodies

import type { TaskSpec } from '../types.js';

/** Common programming stop words to filter out */
const STOP_WORDS = new Set([
  'the', 'a', 'an', 'is', 'are', 'was', 'were', 'be', 'been', 'being',
  'have', 'has', 'had', 'do', 'does', 'did', 'will', 'would', 'could',
  'should', 'may', 'might', 'shall', 'can', 'need', 'must',
  'to', 'of', 'in', 'for', 'on', 'with', 'at', 'by', 'from', 'as',
  'into', 'through', 'during', 'before', 'after', 'above', 'below',
  'and', 'but', 'or', 'nor', 'not', 'so', 'yet', 'both', 'either',
  'this', 'that', 'these', 'those', 'it', 'its', 'we', 'they', 'them',
  'i', 'me', 'my', 'you', 'your', 'he', 'she', 'his', 'her',
  'if', 'then', 'else', 'when', 'up', 'out', 'no', 'all', 'each',
  'also', 'just', 'about', 'more', 'some', 'any', 'only', 'very',
  'fix', 'add', 'update', 'change', 'make', 'use', 'get', 'set',
  'new', 'old', 'code', 'file', 'files',
]);

/** Extract identifiers (camelCase, snake_case, PascalCase, etc.) */
function extractIdentifiers(text: string): string[] {
  const patterns = [
    /[a-z][a-zA-Z0-9]*(?:[A-Z][a-zA-Z0-9]*)*/g,  // camelCase
    /[A-Z][a-zA-Z0-9]+/g,                           // PascalCase
    /[a-z][a-z0-9]*(?:_[a-z0-9]+)+/g,              // snake_case
    /[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)+/g,              // SCREAMING_SNAKE
  ];

  const ids = new Set<string>();
  for (const pattern of patterns) {
    const matches = text.match(pattern);
    if (matches) {
      for (const m of matches) {
        if (m.length > 2 && !STOP_WORDS.has(m.toLowerCase())) {
          ids.add(m);
        }
      }
    }
  }
  return [...ids];
}

/** Extract file path patterns from text */
function extractFilePatterns(text: string): string[] {
  const patterns = [
    /[\w./\\-]+\.[a-zA-Z]{1,6}/g,           // file.ext
    /[\w./\\-]+\//g,                          // directory/
    /src\/[\w./\\-]+/g,                       // src/path
    /(?:components|utils|lib|hooks|pages|api|services)\/[\w./\\-]*/g,
  ];

  const files = new Set<string>();
  for (const pattern of patterns) {
    const matches = text.match(pattern);
    if (matches) {
      for (const m of matches) {
        files.add(m.replace(/\/+$/, ''));
      }
    }
  }
  return [...files];
}

/** Tokenize text into meaningful terms */
function tokenize(text: string): string[] {
  // Split camelCase and PascalCase
  const expanded = text.replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2');

  const words = expanded
    .toLowerCase()
    .replace(/[^a-z0-9\s_-]/g, ' ')
    .split(/\s+/)
    .filter(w => w.length > 2 && !STOP_WORDS.has(w));

  return [...new Set(words)];
}

/** Parse a task description into a structured TaskSpec */
export function parseTask(description: string): TaskSpec {
  return {
    description,
    tokens: tokenize(description),
    filePatterns: extractFilePatterns(description),
    identifiers: extractIdentifiers(description),
  };
}

/** Parse a commit message (first line = summary, rest = body) */
export function parseCommitMessage(message: string): TaskSpec {
  const lines = message.trim().split('\n');
  const summary = lines[0] ?? '';
  const body = lines.slice(1).join('\n');

  // Conventional commit: type(scope): description
  const conventional = summary.match(/^(\w+)(?:\(([^)]+)\))?\s*:\s*(.+)$/);
  let description = summary;
  const extraTokens: string[] = [];

  if (conventional) {
    const [, type, scope, desc] = conventional;
    description = desc ?? summary;
    if (type) extraTokens.push(type);
    if (scope) extraTokens.push(...scope.split(/[,/]/));
  }

  const fullText = `${description}\n${body}`;
  const spec = parseTask(fullText);
  spec.tokens = [...new Set([...extraTokens.map(t => t.toLowerCase()), ...spec.tokens])];
  return spec;
}

/** Parse a PR description (may include markdown, checklists, etc.) */
export function parsePRDescription(title: string, body: string): TaskSpec {
  // Strip markdown formatting
  const cleanBody = body
    .replace(/```[\s\S]*?```/g, '')  // code blocks
    .replace(/`[^`]+`/g, '')         // inline code
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')  // links
    .replace(/#{1,6}\s*/g, '')       // headers
    .replace(/[*_~]+/g, '')          // emphasis
    .replace(/- \[[ x]\]/g, '');     // checklists

  return parseTask(`${title}\n${cleanBody}`);
}

export { tokenize, extractIdentifiers, extractFilePatterns, STOP_WORDS };
