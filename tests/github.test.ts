import { describe, expect, it } from 'vitest';
import { join } from 'node:path';
import { annotation, repoPath } from '../src/github.js';

describe('repoPath', () => {
  const root = join('/', 'work', 'repo');
  it('is the path from the repository root inside GitHub Actions', () => {
    expect(repoPath('ci.env', join(root, 'apps', 'web'), { GITHUB_WORKSPACE: root })).toBe(
      'apps/web/ci.env',
    );
  });
  it('is unchanged outside Actions, or for a file outside the workspace', () => {
    expect(repoPath('ci.env', join(root, 'apps'), {})).toBe('ci.env');
    expect(repoPath('../../x.env', root, { GITHUB_WORKSPACE: root })).toBe('../../x.env');
  });
});

describe('annotation', () => {
  it('writes a workflow command with file and line', () => {
    expect(annotation('error', 'PORT must be a port', { file: '.env', line: 3 })).toBe(
      '::error file=.env,line=3,title=envguard::PORT must be a port',
    );
  });

  it('escapes what GitHub would misread, and uses forward slashes', () => {
    expect(annotation('warning', '50% done\nnext', { file: 'a\\b,c:d.env' })).toBe(
      '::warning file=a/b%2Cc%3Ad.env,title=envguard::50%25 done%0Anext',
    );
  });

  it('leaves out the location when there is none', () => {
    expect(annotation('notice', 'hi')).toBe('::notice title=envguard::hi');
  });
});
