import { describe, expect, it } from 'vitest';
import { entropy, isEnvFile, isPlaceholder, isRealEnvFile, scanEnvText } from '../src/scan.js';

// Fake credentials are assembled at run time so no scanner mistakes this file for a leak.
const random = (length: number) =>
  Array.from({ length }, (_, i) => 'aZ3kQ9xL2mP7vR5tW8yB4nC6dF1gH0jS'[(i * 7 + 3) % 32]).join('');
export const FAKE = {
  stripe: 'sk_' + 'live_' + random(24),
  github: 'gh' + 'p_' + random(36),
  aws: 'AK' + 'IA' + 'QWERTYUIOPASDFGH',
  anthropic: 'sk-' + 'ant-' + random(32),
  openai: 'sk-' + 'proj-' + random(32),
  google: 'AI' + 'za' + random(35),
  privateKey: '-----BEGIN ' + 'RSA PRIVATE KEY-----\\nMIIEow\\n-----END RSA PRIVATE KEY-----',
};

const rules = (text: string) => scanEnvText('.env.example', text).map((finding) => finding.rule);

describe('scanEnvText', () => {
  it('recognises well-known credential formats', () => {
    expect(rules(`A=${FAKE.stripe}`)).toEqual(['stripe-live-key']);
    expect(rules(`A=${FAKE.github}`)).toEqual(['github-token']);
    expect(rules(`A=${FAKE.aws}`)).toEqual(['aws-access-key']);
    expect(rules(`A=${FAKE.anthropic}`)).toEqual(['anthropic-key']);
    expect(rules(`A=${FAKE.openai}`)).toEqual(['openai-key']);
    expect(rules(`A=${FAKE.google}`)).toEqual(['google-api-key']);
    expect(rules(`A="${FAKE.privateKey}"`)).toEqual(['private-key']);
  });

  it('points at the line and variable, and never shows the whole secret', () => {
    const [finding] = scanEnvText('.env.example', `PORT=3000\nSTRIPE_KEY=${FAKE.stripe}`);
    expect(finding).toMatchObject({ file: '.env.example', line: 2, variable: 'STRIPE_KEY' });
    expect(finding?.preview).toBe(`sk_l…, ${FAKE.stripe.length} chars`);
    expect(JSON.stringify(finding)).not.toContain(FAKE.stripe);
  });

  it('flags a URL password for a real host, but not for local or placeholder ones', () => {
    expect(rules('DB=postgres://app:' + random(16) + '@db.prod.example.net/app')).toEqual(['url-password']);
    expect(rules('DB=postgres://postgres:postgres@localhost:5432/app')).toEqual([]);
    expect(rules('DB=postgres://app:' + random(16) + '@db:5432/app')).toEqual([]);
    expect(rules('DB=postgres://app:changeme@db.prod.example.net/app')).toEqual([]);
  });

  it('warns about long random values in secret-named variables only', () => {
    expect(scanEnvText('f', `SESSION_SECRET=${random(32)}`)).toMatchObject([
      { rule: 'high-entropy', severity: 'warning' },
    ]);
    expect(rules(`BUILD_HASH=${random(32)}`)).toEqual([]);
    expect(rules('SESSION_SECRET=replace-me-with-a-long-random-string')).toEqual([]);
  });

  it('ignores placeholders and documented example keys', () => {
    expect(rules('STRIPE_KEY=sk_live_xxxxxxxxxxxxxxxxxxxxxxxx')).toEqual([]);
    expect(rules('AWS_ACCESS_KEY_ID=AKIAIOSFODNN7EXAMPLE')).toEqual([]);
    expect(rules('API_KEY=<your-api-key>')).toEqual([]);
    expect(rules('API_KEY=')).toEqual([]);
    expect(rules('STRIPE_KEY=sk_test_abc')).toEqual([]);
  });
});

describe('helpers', () => {
  it('isPlaceholder', () => {
    for (const value of ['', 'changeme', 'your-key', 'xxxx', '...', '${SECRET}', 'example']) {
      expect(isPlaceholder(value)).toBe(true);
    }
    expect(isPlaceholder(random(20))).toBe(false);
  });

  it('entropy is high for random text and low for repetitive text', () => {
    expect(entropy(random(32))).toBeGreaterThan(4);
    expect(entropy('aaaaaaaaaaaaaaaa')).toBe(0);
  });

  it('tells env files from real env files', () => {
    expect(['.env', '.env.local', '.env.example', 'config/app.env'].every(isEnvFile)).toBe(true);
    expect(isEnvFile('.env.schema')).toBe(false);
    expect(isEnvFile('README.md')).toBe(false);
    expect(['.env', '.env.local', 'apps/web/.env.production'].every(isRealEnvFile)).toBe(true);
    expect(['.env.example', '.env.sample', '.env.template', 'app.env'].some(isRealEnvFile)).toBe(false);
  });
});
