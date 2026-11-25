/**
 * A .env file parser that keeps line numbers, so every problem can point at the line to fix.
 *
 * Supports the syntax most loaders accept: `KEY=value`, an optional `export ` prefix, blank lines,
 * `#` comments, inline `#` comments after unquoted values, single-quoted values (literal),
 * double-quoted values (with \n, \r, \t, \", \\ escapes) and double-quoted values spanning lines.
 */

export interface EnvEntry {
  readonly key: string;
  readonly value: string;
  readonly line: number;
}

export interface EnvParseProblem {
  readonly line: number;
  readonly message: string;
}

export interface ParsedEnvFile {
  /** Every assignment in file order, duplicates included. */
  readonly entries: readonly EnvEntry[];
  /** The value each key ends up with (the last assignment wins, as in most loaders). */
  readonly values: ReadonlyMap<string, EnvEntry>;
  readonly problems: readonly EnvParseProblem[];
}

const KEY = /^[A-Za-z_][A-Za-z0-9_.-]*$/;

export function parseDotenv(source: string): ParsedEnvFile {
  const lines = source.replace(/^﻿/, '').split(/\r?\n/);
  const entries: EnvEntry[] = [];
  const problems: EnvParseProblem[] = [];

  for (let index = 0; index < lines.length; index++) {
    const lineNumber = index + 1;
    let line = (lines[index] ?? '').trim();
    if (line === '' || line.startsWith('#')) continue;
    if (line.startsWith('export ')) line = line.slice('export '.length).trimStart();

    const eq = line.indexOf('=');
    if (eq === -1) {
      problems.push({ line: lineNumber, message: `expected KEY=value, found "${truncate(line)}"` });
      continue;
    }
    const key = line.slice(0, eq).trim();
    if (!KEY.test(key)) {
      problems.push({ line: lineNumber, message: `"${truncate(key)}" is not a valid variable name` });
      continue;
    }

    let rest = line.slice(eq + 1).trimStart();
    let value: string;
    const quote = rest[0];

    if (quote === '"') {
      // A double-quoted value may continue over the following lines until its closing quote.
      let body = rest.slice(1);
      let close = findClosingDoubleQuote(body);
      while (close === -1 && index + 1 < lines.length) {
        index++;
        body += '\n' + (lines[index] ?? '');
        close = findClosingDoubleQuote(body);
      }
      if (close === -1) {
        problems.push({ line: lineNumber, message: `${key}: the double quote is never closed` });
        continue;
      }
      value = unescapeDoubleQuoted(body.slice(0, close));
      rest = body.slice(close + 1);
    } else if (quote === "'") {
      const close = rest.indexOf("'", 1);
      if (close === -1) {
        problems.push({ line: lineNumber, message: `${key}: the single quote is never closed` });
        continue;
      }
      value = rest.slice(1, close);
      rest = rest.slice(close + 1);
    } else {
      const comment = rest.search(/\s#/);
      value = (comment === -1 ? rest : rest.slice(0, comment)).trim();
      rest = '';
    }

    const trailing = rest.trim();
    if (trailing !== '' && !trailing.startsWith('#')) {
      problems.push({
        line: lineNumber,
        message: `${key}: unexpected text after the closing quote: "${truncate(trailing)}"`,
      });
      continue;
    }

    entries.push({ key, value, line: lineNumber });
  }

  const values = new Map<string, EnvEntry>();
  for (const entry of entries) values.set(entry.key, entry);
  return { entries, values, problems };
}

function findClosingDoubleQuote(body: string): number {
  for (let i = 0; i < body.length; i++) {
    if (body[i] === '\\') {
      i++;
      continue;
    }
    if (body[i] === '"') return i;
  }
  return -1;
}

function unescapeDoubleQuoted(body: string): string {
  return body.replace(/\\(.)/g, (_, char: string) => {
    switch (char) {
      case 'n':
        return '\n';
      case 'r':
        return '\r';
      case 't':
        return '\t';
      default:
        return char;
    }
  });
}

function truncate(text: string, max = 40): string {
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}
