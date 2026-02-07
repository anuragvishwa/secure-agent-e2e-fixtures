#!/usr/bin/env npx tsx

import fs from 'node:fs';
import path from 'node:path';

type FixtureKind = 'safe' | 'vuln' | 'cross-file' | 'secret-generated';

interface FixtureExpected {
  scanCategories: string[];
  contractFramework: string;
  graphFindingCategories: string[];
  minCounts: {
    findings: number;
    entries: number;
    sources: number;
    sinks: number;
    auth: number;
  };
}

interface FixtureSpec {
  id: string;
  pathPrefix: string;
  framework: string;
  kind: FixtureKind;
  expected: FixtureExpected;
}

interface Catalog {
  schemaVersion: number;
  fixtures: FixtureSpec[];
}

interface CliArgs {
  apiUrl: string;
  apiKey: string;
  repoId: string;
  ref?: string;
  only?: string;
  outPath: string;
  checkScanApi: boolean;
}

interface ApiResult {
  ok: boolean;
  status: number;
  data?: any;
  error?: string;
}

interface CheckResult {
  ok: boolean;
  details: string;
}

interface FixtureRunResult {
  id: string;
  pathPrefix: string;
  contract: CheckResult;
  graph: CheckResult;
}

const NON_DETERMINISTIC_SCAN_CATEGORIES = new Set(['policy_removal']);

function parseArgs(argv: string[]): CliArgs {
  const tokens = argv.slice(2);
  const args: Partial<CliArgs> = {
    outPath: '/tmp/e2e-fixture-validation.json',
    checkScanApi: false,
  };

  for (let i = 0; i < tokens.length; i += 1) {
    const token = tokens[i];
    const next = tokens[i + 1];

    if (token === '--api-url') {
      args.apiUrl = next;
      i += 1;
      continue;
    }
    if (token === '--api-key') {
      args.apiKey = next;
      i += 1;
      continue;
    }
    if (token === '--repo-id') {
      args.repoId = next;
      i += 1;
      continue;
    }
    if (token === '--ref') {
      args.ref = next;
      i += 1;
      continue;
    }
    if (token === '--only') {
      args.only = next;
      i += 1;
      continue;
    }
    if (token === '--out') {
      args.outPath = next;
      i += 1;
      continue;
    }
    if (token === '--check-scan-api') {
      args.checkScanApi = true;
      continue;
    }
  }

  if (!args.apiUrl || !args.apiKey || !args.repoId) {
    console.error(
      'Usage: npx tsx scripts/validate-e2e-fixtures.ts --api-url <url> --api-key <key> --repo-id <id> [--ref <ref>] [--only <fixture-id>] [--check-scan-api] [--out <file>]'
    );
    process.exit(1);
  }

  return args as CliArgs;
}

function readCatalog(): Catalog {
  const catalogPath = path.resolve(process.cwd(), 'testbeds/e2e-fixtures/catalog.json');
  const raw = fs.readFileSync(catalogPath, 'utf8');
  return JSON.parse(raw) as Catalog;
}

async function apiRequest(args: CliArgs, endpoint: string, body: Record<string, unknown>): Promise<ApiResult> {
  try {
    const response = await fetch(`${args.apiUrl}${endpoint}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${args.apiKey}`,
      },
      body: JSON.stringify(body),
    });

    const text = await response.text();
    let data: any = null;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      data = text;
    }

    if (!response.ok) {
      const message =
        data?.error || data?.message || data?.detail || response.statusText || `HTTP ${response.status}`;
      return { ok: false, status: response.status, error: String(message), data };
    }

    return { ok: true, status: response.status, data };
  } catch (error) {
    return { ok: false, status: 0, error: (error as Error).message };
  }
}

function assertCategories(actual: string[], expected: string[]): { ok: boolean; missing: string[] } {
  const missing = expected.filter((value) => !actual.includes(value));
  return { ok: missing.length === 0, missing };
}

function assertMinCounts(actual: Record<string, number>, expected: FixtureExpected['minCounts']): { ok: boolean; errors: string[] } {
  const errors: string[] = [];
  for (const key of Object.keys(expected) as Array<keyof FixtureExpected['minCounts']>) {
    const actualValue = actual[key] ?? 0;
    const requiredValue = expected[key];
    if (actualValue < requiredValue) {
      errors.push(`${key}: expected >= ${requiredValue}, got ${actualValue}`);
    }
  }
  return { ok: errors.length === 0, errors };
}

async function runFixtureChecks(args: CliArgs, spec: FixtureSpec): Promise<FixtureRunResult> {
  const payload: Record<string, unknown> = {
    repoId: args.repoId,
    pathPrefix: spec.pathPrefix,
  };
  if (args.ref) payload.ref = args.ref;

  const contractResponse = await apiRequest(args, '/v1/contracts/generate-from-repo', payload);
  const graphResponse = await apiRequest(args, '/v1/security-graph/extract-from-repo', payload);

  let contract: CheckResult;
  if (!contractResponse.ok) {
    contract = { ok: false, details: contractResponse.error || 'contract request failed' };
  } else {
    const frameworkId = String(contractResponse.data?.frameworkId || '');
    const confidence = Number(contractResponse.data?.confidence ?? -1);
    const warningsCount = Array.isArray(contractResponse.data?.warnings) ? contractResponse.data.warnings.length : -1;

    const ok =
      frameworkId === spec.expected.contractFramework &&
      Number.isFinite(confidence) &&
      confidence >= 0 &&
      warningsCount >= 0;

    contract = {
      ok,
      details: `framework=${frameworkId}, confidence=${confidence}, warnings=${warningsCount}`,
    };
  }

  let graph: CheckResult;
  if (!graphResponse.ok) {
    graph = { ok: false, details: graphResponse.error || 'graph request failed' };
  } else {
    const summary = graphResponse.data?.summary || {};
    const findings = Array.isArray(graphResponse.data?.findings) ? graphResponse.data.findings : [];
    const categories = Array.from(new Set(findings.map((f: any) => String(f.category || ''))));

    const categoryCheck = assertCategories(categories, spec.expected.graphFindingCategories);
    const countCheck = assertMinCounts(
      {
        findings: findings.length,
        entries: Number(summary.entries || 0),
        sources: Number(summary.sources || 0),
        sinks: Number(summary.sinks || 0),
        auth: Number(summary.auth || 0),
      },
      spec.expected.minCounts
    );

    const ok = categoryCheck.ok && countCheck.ok;
    const errors = [
      ...countCheck.errors,
      ...categoryCheck.missing.map((value) => `missing graph category: ${value}`),
    ];

    graph = {
      ok,
      details:
        errors.length > 0
          ? errors.join('; ')
          : `findings=${findings.length}, entries=${summary.entries || 0}, sources=${summary.sources || 0}, sinks=${summary.sinks || 0}, auth=${summary.auth || 0}`,
    };
  }

  return {
    id: spec.id,
    pathPrefix: spec.pathPrefix,
    contract,
    graph,
  };
}

async function runScanApiSmoke(args: CliArgs, fixtures: FixtureSpec[]): Promise<CheckResult> {
  const payload: Record<string, unknown> = {
    repository_id: args.repoId,
  };
  if (args.ref) payload.branch = args.ref;

  const scanResponse = await apiRequest(args, '/v1/scans', payload);
  if (!scanResponse.ok) {
    return { ok: false, details: scanResponse.error || 'failed to trigger scan' };
  }

  const scanId = scanResponse.data?.id;
  if (!scanId) {
    return { ok: false, details: 'scan response missing id' };
  }

  const response = await fetch(`${args.apiUrl}/v1/scans/${scanId}/findings`, {
    headers: {
      Authorization: `Bearer ${args.apiKey}`,
    },
  });

  const findingsJson = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = findingsJson?.error || findingsJson?.message || response.statusText;
    return { ok: false, details: `scan findings failed: ${String(message)}` };
  }

  const findings = Array.isArray(findingsJson?.findings) ? findingsJson.findings : [];
  const categories = Array.from(new Set(findings.map((f: any) => String(f.category || ''))));

  const expectedDeterministic = Array.from(
    new Set(
      fixtures
        .flatMap((fixture) => fixture.expected.scanCategories)
        .filter((category) => !NON_DETERMINISTIC_SCAN_CATEGORIES.has(category))
    )
  );

  const missing = expectedDeterministic.filter((category) => !categories.includes(category));

  const ok = findings.length > 0 && missing.length === 0;
  const details = `scanId=${scanId}, findings=${findings.length}, categories=${categories.join(',') || '(none)'}${missing.length > 0 ? `, missing=${missing.join(',')}` : ''}`;

  return { ok, details };
}

function writeReport(outPath: string, data: Record<string, unknown>): void {
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify(data, null, 2) + '\n', 'utf8');
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv);
  const catalog = readCatalog();

  const fixtures = catalog.fixtures
    .filter((fixture) => (args.only ? fixture.id === args.only : true))
    .filter((fixture) => {
      if (fixture.kind !== 'secret-generated') return true;
      const target = path.resolve(process.cwd(), fixture.pathPrefix);
      return fs.existsSync(target);
    });

  if (fixtures.length === 0) {
    console.error('No fixtures selected for validation.');
    process.exit(1);
  }

  const results: FixtureRunResult[] = [];
  for (const fixture of fixtures) {
    const result = await runFixtureChecks(args, fixture);
    results.push(result);
  }

  const scanApiSmoke = args.checkScanApi ? await runScanApiSmoke(args, fixtures) : undefined;

  const failed = results.filter((result) => !result.contract.ok || !result.graph.ok);

  for (const result of results) {
    const status = result.contract.ok && result.graph.ok ? 'PASS' : 'FAIL';
    console.log(`[${status}] ${result.id}`);
    console.log(`  contract: ${result.contract.details}`);
    console.log(`  graph: ${result.graph.details}`);
  }

  if (scanApiSmoke) {
    console.log(`[${scanApiSmoke.ok ? 'PASS' : 'FAIL'}] scan-api-smoke ${scanApiSmoke.details}`);
  }

  const report = {
    generatedAt: new Date().toISOString(),
    apiUrl: args.apiUrl,
    repoId: args.repoId,
    ref: args.ref || null,
    only: args.only || null,
    fixtures: results,
    scanApiSmoke,
    summary: {
      total: results.length,
      failed: failed.length,
      passed: results.length - failed.length,
    },
  };

  writeReport(args.outPath, report);
  console.log(`Wrote report to ${args.outPath}`);

  if (failed.length > 0 || (scanApiSmoke && !scanApiSmoke.ok)) {
    process.exit(1);
  }
}

main().catch((error) => {
  console.error(`Validation failed: ${(error as Error).message}`);
  process.exit(1);
});
