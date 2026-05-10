import { describe, it, expect } from 'vitest';
import { parseTask, parseCommitMessage, parsePRDescription, tokenize, extractIdentifiers, extractFilePatterns } from '../src/parsers/scope-parser.js';

describe('tokenize', () => {
  it('splits words and removes stop words', () => {
    const tokens = tokenize('Add user authentication to the login page');
    expect(tokens).toContain('user');
    expect(tokens).toContain('authentication');
    expect(tokens).toContain('login');
    expect(tokens).toContain('page');
    expect(tokens).not.toContain('the');
    expect(tokens).not.toContain('to');
  });

  it('splits camelCase', () => {
    const tokens = tokenize('Fix handleUserLogin function');
    expect(tokens).toContain('handle');
    expect(tokens).toContain('user');
    expect(tokens).toContain('login');
  });

  it('handles empty string', () => {
    expect(tokenize('')).toEqual([]);
  });

  it('deduplicates tokens', () => {
    const tokens = tokenize('user user user login login');
    const unique = new Set(tokens);
    expect(tokens.length).toBe(unique.size);
  });
});

describe('extractIdentifiers', () => {
  it('extracts camelCase identifiers', () => {
    const ids = extractIdentifiers('Fix handleUserLogin and processPayment');
    expect(ids).toContain('handleUserLogin');
    expect(ids).toContain('processPayment');
  });

  it('extracts snake_case identifiers', () => {
    const ids = extractIdentifiers('Update user_auth_token validation');
    expect(ids).toContain('user_auth_token');
  });

  it('extracts PascalCase identifiers', () => {
    const ids = extractIdentifiers('Refactor UserService component');
    expect(ids).toContain('UserService');
  });

  it('filters short identifiers', () => {
    const ids = extractIdentifiers('a b cd Fix handleLogin');
    expect(ids).not.toContain('a');
    expect(ids).not.toContain('b');
    expect(ids).not.toContain('cd');
  });
});

describe('extractFilePatterns', () => {
  it('extracts file paths with extensions', () => {
    const patterns = extractFilePatterns('Update src/auth/login.ts and utils/hash.ts');
    expect(patterns).toContain('src/auth/login.ts');
    expect(patterns).toContain('utils/hash.ts');
  });

  it('extracts directory patterns', () => {
    const patterns = extractFilePatterns('Changes in components/auth/ directory');
    expect(patterns.some(p => p.includes('components'))).toBe(true);
  });
});

describe('parseTask', () => {
  it('returns structured task spec', () => {
    const spec = parseTask('Add user authentication to src/auth/login.ts');
    expect(spec.description).toBe('Add user authentication to src/auth/login.ts');
    expect(spec.tokens.length).toBeGreaterThan(0);
    expect(spec.filePatterns).toContain('src/auth/login.ts');
  });

  it('extracts identifiers from task', () => {
    const spec = parseTask('Fix handleUserLogin in UserService');
    expect(spec.identifiers).toContain('handleUserLogin');
    expect(spec.identifiers).toContain('UserService');
  });
});

describe('parseCommitMessage', () => {
  it('parses conventional commit', () => {
    const spec = parseCommitMessage('feat(auth): add JWT token validation');
    expect(spec.tokens).toContain('feat');
    expect(spec.tokens).toContain('auth');
    expect(spec.tokens).toContain('token');
    expect(spec.tokens).toContain('validation');
  });

  it('parses plain commit message', () => {
    const spec = parseCommitMessage('Fix login page crash on empty password');
    expect(spec.tokens).toContain('login');
    expect(spec.tokens).toContain('page');
    expect(spec.tokens).toContain('crash');
    expect(spec.tokens).toContain('password');
  });

  it('includes body tokens', () => {
    const spec = parseCommitMessage('Fix auth bug\n\nThe handleLogin function was not checking for null tokens');
    expect(spec.tokens).toContain('handle');
    expect(spec.tokens).toContain('login');
    expect(spec.tokens).toContain('tokens');
  });
});

describe('parsePRDescription', () => {
  it('strips markdown and extracts tokens', () => {
    const spec = parsePRDescription(
      'Add user authentication',
      '## Changes\n- Added `handleLogin` function\n- Updated **UserService**\n```\ncode block\n```'
    );
    expect(spec.tokens).toContain('user');
    expect(spec.tokens).toContain('authentication');
    expect(spec.tokens).toContain('updated');
  });
});
