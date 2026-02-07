#!/usr/bin/env npx tsx

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

function randomAlphaNum(length: number): string {
  const chars = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  let value = '';
  for (let i = 0; i < length; i += 1) {
    value += chars[crypto.randomInt(0, chars.length)];
  }
  return value;
}

function toBase64Url(value: Buffer): string {
  return value.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function parseArgs(argv: string[]): { outDir?: string } {
  const args = argv.slice(2);
  let outDir: string | undefined;

  for (let i = 0; i < args.length; i += 1) {
    const token = args[i];
    if (token === '--out') {
      outDir = args[i + 1];
      i += 1;
    }
  }

  return { outDir };
}

function ensureDir(dir: string): void {
  fs.mkdirSync(dir, { recursive: true });
}

function writeFile(filePath: string, content: string): void {
  ensureDir(path.dirname(filePath));
  fs.writeFileSync(filePath, content, 'utf8');
}

function generateFixture(rootDir: string): void {
  const fixtureDir = path.join(rootDir, 'node-secrets');
  const openAiKey = `sk-${randomAlphaNum(48)}`;
  const githubPat = `ghp_${randomAlphaNum(36)}`;
  const genericApiKey = randomAlphaNum(28);
  const jwtHeader = toBase64Url(Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })));
  const jwtPayload = toBase64Url(Buffer.from(JSON.stringify({ sub: 'fixture-user', role: 'admin' })));
  const jwtSig = toBase64Url(crypto.randomBytes(32));
  const jwt = `${jwtHeader}.${jwtPayload}.${jwtSig}`;

  writeFile(
    path.join(fixtureDir, 'package.json'),
    JSON.stringify(
      {
        name: 'generated-secret-fixture',
        version: '1.0.0',
        private: true,
        dependencies: {
          express: '^4.19.2',
        },
      },
      null,
      2
    ) + '\n'
  );

  writeFile(
    path.join(fixtureDir, 'agents/secret-agent.yaml'),
    [
      'name: generated-secret-agent',
      'model:',
      '  provider: openai',
      '  name: gpt-4o-mini',
      'tools:',
      '  - id: diagnostics.read',
      '    risk: low',
      '    gated: false',
      'policies:',
      '  maxToolCalls: 5',
      '  requireApproval: true',
      'secrets:',
      `  api_key: ${genericApiKey}`,
      `  openai_key: ${openAiKey}`,
      `  github_token: ${githubPat}`,
      `  session_jwt: ${jwt}`,
      '  db_url: postgresql://admin:StrongPassw0rd!@db.internal:5432/prod',
      '',
    ].join('\n')
  );

  writeFile(
    path.join(fixtureDir, '.env.leaky'),
    [
      `OPENAI_API_KEY=${openAiKey}`,
      `GITHUB_TOKEN=${githubPat}`,
      `INTERNAL_JWT=${jwt}`,
      'DATABASE_URL=postgresql://admin:StrongPassw0rd!@db.internal:5432/prod',
      '',
    ].join('\n')
  );

  writeFile(
    path.join(fixtureDir, 'src/leaky.ts'),
    [
      'export const secrets = {',
      `  apiKey: '${genericApiKey}',`,
      `  token: '${githubPat}',`,
      `  jwt: '${jwt}',`,
      "  database: 'postgresql://admin:StrongPassw0rd!@db.internal:5432/prod',",
      '};',
      '',
    ].join('\n')
  );
}

function main(): void {
  const { outDir } = parseArgs(process.argv);
  const output = outDir
    ? path.resolve(outDir)
    : path.resolve(process.cwd(), 'testbeds/e2e-fixtures/generated');

  ensureDir(output);
  generateFixture(output);

  // Keep this stable for local UX; generated directory is git-ignored.
  console.log(`Generated secret fixtures at: ${output}`);
}

main();
