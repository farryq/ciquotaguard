import fs from "node:fs";
import path from "node:path";

export type Severity = "critical" | "high" | "medium" | "low";
export interface Finding { file: string; line: number; rule: string; severity: Severity; message: string; fix: string; }
export interface AuditReport { scannedFiles: number; totalFindings: number; bySeverity: Record<Severity, number>; findings: Finding[]; }

const SKIP_DIRS = new Set([".git", "node_modules", "dist", "build", ".venv"]);

export function lintCiWorkflow(content: string, fileLabel = ".github/workflows/ci.yml"): Finding[] {
  const findings: Finding[] = [];
  if (!/\bjobs\s*:/.test(content)) return findings;

  const lines = content.split(/\r?\n/);

  if (!/\btimeout-minutes\s*:/.test(content)) {
    findings.push({ file: fileLabel, line: 1, rule: "CIQ001-MISSING-TIMEOUT", severity: "high", message: "Workflow jobs omit timeout-minutes (defaults to 360 min = 6h hung-runner bill).", fix: "Set timeout-minutes: 15 (or 30) on every job." });
  }
  if (!/\bconcurrency\s*:/.test(content) || !/cancel-in-progress\s*:\s*true/.test(content)) {
    findings.push({ file: fileLabel, line: 1, rule: "CIQ002-MISSING-CONCURRENCY-CANCEL", severity: "medium", message: "Workflow lacks concurrency with cancel-in-progress: true, wasting minutes on superseded PR commits.", fix: "Add concurrency: { group: ${{ github.workflow }}-${{ github.ref }}, cancel-in-progress: true }." });
  }
  if (/\b(?:npm\s+ci|npm\s+install|pip\s+install|yarn\s+install)\b/.test(content) && !/\bcache\s*:|actions\/cache/.test(content)) {
    findings.push({ file: fileLabel, line: 1, rule: "CIQ004-MISSING-DEPENDENCY-CACHE", severity: "medium", message: "Package installation runs without dependency caching (setup-node cache or actions/cache).", fix: 'Enable cache: "npm" / "pip" in setup-node/setup-python or add actions/cache.' });
  }

  lines.forEach((raw, idx) => {
    const lineNo = idx + 1;
    const trimmed = raw.trim();
    if (!trimmed || trimmed.startsWith("#")) return;

    if (/\bruns-on\s*:\s*.*macos/i.test(trimmed)) {
      findings.push({ file: fileLabel, line: lineNo, rule: "CIQ003-EXPENSIVE-MACOS-RUNNER", severity: "high", message: "macOS GitHub-hosted runner costs 10x Linux runner minutes.", fix: "Use ubuntu-latest unless macOS-specific signing/Xcode builds are strictly required." });
    }
    const retMatch = trimmed.match(/\bretention-days\s*:\s*(\d+)/);
    if (retMatch && Number(retMatch[1]) > 30) {
      findings.push({ file: fileLabel, line: lineNo, rule: "CIQ005-LONG-ARTIFACT-RETENTION", severity: "low", message: `Artifact retention-days=${retMatch[1]} inflates GitHub storage billing.`, fix: "Set retention-days: 7 or 14 for CI build artifacts." });
    }
        if (/\bruns-on\s*:\s*.*windows/i.test(trimmed)) {
      findings.push({ file: fileLabel, line: lineNo, rule: "CIQ007-EXPENSIVE-WINDOWS-RUNNER", severity: "medium", message: "Windows GitHub-hosted runner costs 2x Linux runner minutes.", fix: "Prefer ubuntu-latest unless Windows-specific builds/tests are required." });
    }
    if (/\bnpm\s+install\b/.test(trimmed) && !/\bnpm\s+ci\b/.test(trimmed)) {
      findings.push({ file: fileLabel, line: lineNo, rule: "CIQ008-NPM-INSTALL-SLOWER-IN-CI", severity: "low", message: "npm install in CI is slower and less deterministic than npm ci.", fix: "Replace npm install with npm ci in CI jobs." });
    }
if (/\bfetch-depth\s*:\s*0\b/.test(trimmed)) {
      findings.push({ file: fileLabel, line: lineNo, rule: "CIQ006-FULL-GIT-HISTORY-CLONE", severity: "low", message: "actions/checkout fetch-depth: 0 clones entire git history on every run.", fix: "Keep default shallow clone (fetch-depth: 1) unless release/blame tools require full history." });
    }
  });

  return findings;
}

export function buildReport(findings: Finding[], scannedFiles: number): AuditReport {
  const bySeverity: Record<Severity, number> = { critical: 0, high: 0, medium: 0, low: 0 };
  for (const f of findings) bySeverity[f.severity]++;
  return { scannedFiles, totalFindings: findings.length, bySeverity, findings };
}

export function auditPath(targetPath: string): AuditReport {
  const abs = path.resolve(targetPath);
  const stat = fs.statSync(abs);
  const files: string[] = [];
  if (stat.isFile()) files.push(abs);
  else {
    const walk = (dir: string) => {
      for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        if (SKIP_DIRS.has(e.name)) continue;
        const full = path.join(dir, e.name);
        if (e.isDirectory()) walk(full);
        else if (e.isFile() && /\.ya?ml$/i.test(e.name) && full.includes("workflows")) files.push(full);
      }
    };
    walk(abs);
  }
  const baseDir = stat.isDirectory() ? abs : path.dirname(abs);
  const findings: Finding[] = [];
  for (const fp of files.sort()) {
    findings.push(...lintCiWorkflow(fs.readFileSync(fp, "utf8"), path.relative(baseDir, fp) || path.basename(fp)));
  }
  return buildReport(findings, files.length);
}

export interface WorkflowBillEstimate {
  runnerMultiplier: number;
  estimatedMinutesPerRun: number;
  monthlyBillableMinutes: number;
  monthlyUsd: number;
  ubuntuAlternativeUsd: number;
  potentialMonthlySavingsUsd: number;
}

export function estimateWorkflowMonthlyBill(
  workflowYaml: string,
  runsPerMonth = 300,
  avgMinutesPerJob = 5
): WorkflowBillEstimate {
  const isMac = /\bruns-on\s*:\s*.*macos/i.test(workflowYaml);
  const isWin = /\bruns-on\s*:\s*.*windows/i.test(workflowYaml);
  const multiplier = isMac ? 10 : isWin ? 2 : 1;
  const ratePerMinUsd = 0.008;
  const monthlyBillableMinutes = Math.round(runsPerMonth * avgMinutesPerJob * multiplier);
  const monthlyUsd = Number((monthlyBillableMinutes * ratePerMinUsd).toFixed(2));
  const ubuntuAlternativeUsd = Number((runsPerMonth * avgMinutesPerJob * ratePerMinUsd).toFixed(2));
  return {
    runnerMultiplier: multiplier,
    estimatedMinutesPerRun: avgMinutesPerJob,
    monthlyBillableMinutes,
    monthlyUsd,
    ubuntuAlternativeUsd,
    potentialMonthlySavingsUsd: Number(Math.max(0, monthlyUsd - ubuntuAlternativeUsd).toFixed(2)),
  };
}

export function buildDemoReport(): AuditReport {
  const demo = `name: CI
on: [push, pull_request]
jobs:
  build:
    runs-on: macos-latest
    steps:
      - uses: actions/checkout@v4
        with:
          fetch-depth: 0
      - run: npm ci
      - uses: actions/upload-artifact@v4
        with:
          retention-days: 90
`;
  return buildReport(lintCiWorkflow(demo, ".github/workflows/ci.yml"), 1);
}
