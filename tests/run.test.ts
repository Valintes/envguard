import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { run, type RunIo } from '../src/run.js';
import { VERSION } from '../src/version.js';

let dir: string;
let out: string;
let err: string;

function io(env: Record<string, string> = {}): RunIo {
  return {
    cwd: dir,
    env,
    stdout: (text) => (out += text),
    stderr: (text) => (err += text),
    color: false,
  };
}

function write(name: string, content: string) {
  writeFileSync(join(dir, name), content);
}

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'envguard-'));
  out = '';
  err = '';
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

describe('envguard check', () => {
  it('exits 0 with a short success line when everything is valid', () => {
    write('.env.schema', 'PORT = port\nNAME = string default=x');
    write('.env', 'PORT=3000');
    expect(run([], io())).toBe(0);
    expect(out).toContain('✔ 2 variables checked, all valid (default used for NAME)');
  });

  it('exits 1 and lists each problem with its file and line, hiding secrets', () => {
    write('.env.schema', 'PORT = port\nTOKEN = string(min=20) secret\nURL = url');
    write('.env', 'PORT=abc\nTOKEN=tooshort-secret\nEXTRA=1');
    expect(run(['check'], io())).toBe(1);
    expect(out).toContain('✖ PORT   .env:1 "abc" must be a port number (1-65535)');
    expect(out).toContain('✖ TOKEN  .env:2 must be at least 20 characters');
    expect(out).toContain('✖ URL    is required but not set (url)');
    expect(out).toContain('⚠ EXTRA  .env:3 is not in the schema');
    expect(out).toContain('✖ 3 errors  ⚠ 1 warning');
    expect(out).not.toContain('tooshort-secret');
  });

  it('checks the process environment with --process, with no .env needed', () => {
    write('.env.schema', 'PORT = port\nHOST = string');
    expect(run(['--process'], io({ PORT: '8080', HOST: 'db', UNRELATED: 'x' }))).toBe(0);
    expect(run(['--process'], io({ PORT: 'nope', HOST: 'db' }))).toBe(1);
    expect(out).toContain('PORT  process environment "nope" must be a port number');
    expect(out).not.toContain('UNRELATED');
  });

  it('layers several --env files, later ones winning', () => {
    write('.env.schema', 'MODE = enum(a,b)');
    write('.env', 'MODE=wrong');
    write('.env.local', 'MODE=b');
    expect(run(['--env', '.env', '--env=.env.local'], io())).toBe(0);
  });

  it('prints JSON with --json', () => {
    write('.env.schema', 'PORT = port');
    write('.env', 'PORT=1');
    expect(run(['--json'], io())).toBe(0);
    expect(JSON.parse(out)).toMatchObject({ ok: true, errors: 0, sources: ['.env'] });
  });

  it('exits 2 with guidance when it cannot run', () => {
    expect(run([], io())).toBe(2);
    expect(err).toContain('no schema at .env.schema');
    err = '';
    write('.env.schema', 'PORT = port');
    expect(run([], io())).toBe(2);
    expect(err).toContain('no .env file here');
    expect(run(['--env', 'missing.env'], io())).toBe(2);
    expect(run(['--bogus'], io())).toBe(2);
    expect(run(['deploy'], io())).toBe(2);
    expect(err).toContain('unknown command "deploy"');
  });
});

describe('envguard init', () => {
  it('writes a schema from .env.example and .env, then check passes on it', () => {
    write('.env.example', 'PORT=3000\nSECRET_TOKEN=\n');
    write('.env', 'PORT=4000\nSECRET_TOKEN=abc123\n');
    expect(run(['init'], io())).toBe(0);
    expect(out).toContain('Wrote .env.schema with 2 variables (1 secret, 0 optional)');
    const schema = readFileSync(join(dir, '.env.schema'), 'utf8');
    expect(schema).not.toContain('abc123');
    out = '';
    expect(run(['check'], io())).toBe(0);
  });

  it('refuses to overwrite a schema without --force', () => {
    write('.env', 'A=1');
    write('.env.schema', 'KEEP = string');
    expect(run(['init'], io())).toBe(2);
    expect(readFileSync(join(dir, '.env.schema'), 'utf8')).toBe('KEEP = string');
    expect(run(['init', '--force'], io())).toBe(0);
    expect(readFileSync(join(dir, '.env.schema'), 'utf8')).toContain('A = int');
  });

  it('exits 2 when there is nothing to learn from', () => {
    expect(run(['init'], io())).toBe(2);
    expect(existsSync(join(dir, '.env.schema'))).toBe(false);
  });
});

describe('envguard check --format github', () => {
  it('annotates the .env line, or the schema line for a missing variable', () => {
    write('.env.schema', 'PORT = port\nURL = url secret');
    write('.env', 'PORT=abc');
    expect(run(['check', '--format', 'github'], io())).toBe(1);
    const lines = out.split('\n');
    expect(lines).toContain(
      '::error file=.env,line=1,title=envguard::PORT must be a port number (1-65535) (found "abc")',
    );
    expect(lines).toContain(
      '::error file=.env.schema,line=2,title=envguard::URL is required but not set (url, secret)',
    );
    // The plain report follows, without colour codes.
    expect(out).toContain('✖ 2 errors');
    expect(out).not.toContain('\u001b[');
  });

  it('refuses an unknown format', () => {
    write('.env.schema', 'PORT = port');
    write('.env', 'PORT=1');
    expect(run(['--format', 'xml'], io())).toBe(2);
    expect(err).toContain('--format must be pretty, json or github');
  });
});

describe('envguard sync', () => {
  it('writes .env.example, then reports it in date; --check fails once it drifts', () => {
    write('.env.schema', 'PORT = port default=3000\nTOKEN = string secret');
    expect(run(['sync', '--check'], io())).toBe(1);
    expect(out).toContain('.env.example is out of date with .env.schema: it does not exist');
    expect(existsSync(join(dir, '.env.example'))).toBe(false);

    out = '';
    expect(run(['sync'], io())).toBe(0);
    expect(out).toContain('Wrote .env.example from .env.schema');
    expect(readFileSync(join(dir, '.env.example'), 'utf8')).toContain('PORT=3000\n');

    out = '';
    expect(run(['sync', '--check'], io())).toBe(0);
    expect(out).toContain('✔ .env.example matches .env.schema');

    write('.env.schema', 'PORT = port default=3000\nTOKEN = string secret\nHOST = string');
    out = '';
    expect(run(['sync', '--check', '--format', 'github'], io())).toBe(1);
    expect(out).toContain('::error file=.env.example,title=envguard::.env.example is out of date');
    expect(out).toContain('it lacks HOST');

    out = '';
    expect(run(['sync'], io())).toBe(0);
    expect(out).toContain('Updated .env.example from .env.schema (added HOST)');
  });

  it('will not sync from a broken schema', () => {
    write('.env.schema', 'PORT = portable');
    expect(run(['sync'], io())).toBe(2);
    expect(err).toContain('.env.schema:1 PORT: unknown type "portable"');
  });
});

describe('envguard scan', () => {
  const stripe = 'sk_' + 'live_' + 'aZ3kQ9xL2mP7vR5tW8yB4nC6';

  function git(...args: string[]) {
    execFileSync('git', args, { cwd: dir, stdio: 'ignore' });
  }

  it('finds a live key in an example file, showing only its start', () => {
    write('.env.example', `PORT=3000\nSTRIPE_KEY=${stripe}\n`);
    expect(run(['scan'], io())).toBe(1);
    expect(out).toContain('.env.example:2  STRIPE_KEY  looks like a live Stripe secret key (sk_l…, 32 chars)');
    expect(out).toContain('(not a Git repository)');
    expect(out).not.toContain(stripe);
  });

  it('flags a real .env file committed to Git, and skips untracked ones', () => {
    git('init', '-q');
    write('.env', 'PORT=3000\n');
    write('.env.example', 'PORT=3000\n');
    expect(run(['scan'], io())).toBe(0);
    expect(out).toContain('envguard scan · 1 file');
    expect(out).toContain('✔ no secrets found');

    git('add', '.env');
    out = '';
    expect(run(['scan', '--json'], io())).toBe(1);
    expect(JSON.parse(out)).toMatchObject({
      ok: false,
      files: ['.env', '.env.example'],
      findings: [{ rule: 'committed-env-file', file: '.env' }],
    });
  });

  it('scans the files it is given, and treats warnings as problems with --strict', () => {
    write('app.env', 'SESSION_SECRET=aZ3kQ9xL2mP7vR5tW8yB4nC6dF1gH0jS\n');
    expect(run(['scan', 'app.env'], io())).toBe(0);
    expect(out).toContain('⚠');
    expect(run(['scan', 'app.env', '--strict'], io())).toBe(1);
    expect(run(['scan', 'missing.env'], io())).toBe(2);
  });
});

describe('help and version', () => {
  it('prints help and the version from package.json', () => {
    expect(run(['--help'], io())).toBe(0);
    expect(out).toContain('Usage');
    out = '';
    expect(run(['--version'], io())).toBe(0);
    const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
    expect(out.trim()).toBe(VERSION);
    expect(pkg.version).toBe(VERSION);
  });
});
