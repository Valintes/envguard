/**
 * Finds secrets that should not be where they are: real-looking keys in example files, and real
 * environment files committed to Git. Matches are only ever shown shortened (`sk_l…, 32 chars`).
 */

import { basename } from 'node:path';
import { parseDotenv } from './dotenv.js';

export type FindingSeverity = 'error' | 'warning';

export interface Finding {
  readonly severity: FindingSeverity;
  readonly rule: string;
  readonly file: string;
  readonly line?: number;
  readonly variable?: string;
  readonly message: string;
  /** A shortened form of what was found, never the whole secret. */
  readonly preview?: string;
}

interface TokenRule {
  readonly rule: string;
  readonly label: string;
  readonly pattern: RegExp;
}

/** Well-known credential formats. Order matters: the first rule that matches a value wins. */
const TOKEN_RULES: readonly TokenRule[] = [
  { rule: 'private-key', label: 'a private key', pattern: /-----BEGIN [A-Z ]*PRIVATE KEY-----/ },
  { rule: 'aws-access-key', label: 'an AWS access key ID', pattern: /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/ },
  {
    rule: 'github-token',
    label: 'a GitHub token',
    pattern: /\b(?:gh[pousr]_[A-Za-z0-9]{36,}|github_pat_[A-Za-z0-9_]{60,})/,
  },
  { rule: 'stripe-live-key', label: 'a live Stripe secret key', pattern: /\b[rs]k_live_[0-9A-Za-z]{16,}/ },
  { rule: 'slack-token', label: 'a Slack token', pattern: /\bxox[abposr]-[0-9A-Za-z-]{10,}/ },
  { rule: 'anthropic-key', label: 'an Anthropic API key', pattern: /\bsk-ant-[A-Za-z0-9_-]{20,}/ },
  { rule: 'openai-key', label: 'an OpenAI API key', pattern: /\bsk-(?:proj-|svcacct-)?[A-Za-z0-9_-]{20,}/ },
  { rule: 'google-api-key', label: 'a Google API key', pattern: /\bAIza[0-9A-Za-z_-]{35}/ },
  { rule: 'sendgrid-key', label: 'a SendGrid API key', pattern: /\bSG\.[\w-]{16,}\.[\w-]{16,}/ },
  {
    rule: 'jwt',
    label: 'a JSON Web Token',
    pattern: /\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/,
  },
];

const SECRET_NAME =
  /(SECRET|TOKEN|PASSWORD|PASSWD|PRIVATE|CREDENTIAL|API_?KEY|ACCESS_?KEY|_KEY$|^KEY$|SALT|SIGNATURE)/i;

const PLACEHOLDER_WORDS =
  /(your|example|placeholder|change|replace|dummy|sample|fake|todo|xxxx|\*\*\*|<|>|\$\{|\.\.\.)/i;

const PLACEHOLDER_EXACT =
  /^(x+|test|secret|password|pass|admin|root|none|null|empty|tbd|key|token|postgres|mysql|user)$/i;

/** Hosts a password in an example URL may safely point at: a laptop or a compose network. */
const LOCAL_HOST = /^(localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\]|host\.docker\.internal|[a-z0-9_-]+)$/i;

/** A value that is clearly a stand-in, not a credential. */
export function isPlaceholder(value: string): boolean {
  return value === '' || PLACEHOLDER_WORDS.test(value) || PLACEHOLDER_EXACT.test(value);
}

/** Shannon entropy in bits per character: random keys score high, words and settings low. */
export function entropy(value: string): number {
  const counts = new Map<string, number>();
  for (const char of value) counts.set(char, (counts.get(char) ?? 0) + 1);
  let bits = 0;
  for (const count of counts.values()) {
    const p = count / value.length;
    bits -= p * Math.log2(p);
  }
  return bits;
}

export function preview(secret: string): string {
  const shown = secret.startsWith('-----BEGIN') ? '-----BEGIN' : secret.slice(0, 4);
  return `${shown}…, ${secret.length} chars`;
}

/** Scans the contents of one env-format file. */
export function scanEnvText(file: string, text: string): Finding[] {
  const findings: Finding[] = [];
  for (const entry of parseDotenv(text).entries) {
    const found = scanValue(entry.key, entry.value);
    if (found !== undefined) findings.push({ ...found, file, line: entry.line, variable: entry.key });
  }
  return findings;
}

function scanValue(
  name: string,
  value: string,
): Omit<Finding, 'file' | 'line' | 'variable'> | undefined {
  for (const { rule, label, pattern } of TOKEN_RULES) {
    const match = pattern.exec(value)?.[0];
    if (match !== undefined && !isPlaceholder(match)) {
      return { severity: 'error', rule, message: `looks like ${label}`, preview: preview(match) };
    }
  }

  const password = urlPassword(value);
  if (password !== undefined) {
    return {
      severity: 'error',
      rule: 'url-password',
      message: 'is a URL with a real-looking password for a non-local host',
      preview: preview(password),
    };
  }

  if (
    SECRET_NAME.test(name) &&
    value.length >= 20 &&
    !isPlaceholder(value) &&
    !/\s/.test(value) &&
    entropy(value) >= 3.5
  ) {
    return {
      severity: 'warning',
      rule: 'high-entropy',
      message: 'looks like a real secret: a long random value in a secret-named variable',
      preview: preview(value),
    };
  }
  return undefined;
}

function urlPassword(value: string): string | undefined {
  if (!/^[a-z][a-z0-9+.-]*:\/\/[^/\s]*:[^/\s]*@/i.test(value)) return undefined;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return undefined;
  }
  const password = decodeURIComponent(url.password);
  if (password === '' || isPlaceholder(password) || password === decodeURIComponent(url.username)) {
    return undefined;
  }
  return LOCAL_HOST.test(url.hostname) ? undefined : password;
}

/** Env-format files worth scanning: `.env`, `.env.example`, `config/app.env` and the like. */
export function isEnvFile(path: string): boolean {
  const name = basename(path);
  if (name === '.env.schema' || name.endsWith('.schema')) return false;
  return /^\.env(\..+)?$/.test(name) || /\.env$/.test(name);
}

/** Example files are meant to be committed; `.env`, `.env.local`, `.env.production` are not. */
export function isRealEnvFile(path: string): boolean {
  const name = basename(path);
  return /^\.env(\..+)?$/.test(name) && !/\.(example|sample|template|dist|defaults|schema)$/.test(name);
}
