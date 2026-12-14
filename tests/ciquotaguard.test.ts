import { describe, expect, it } from "vitest";
import { buildDemoReport } from "../src/auditor.js";
import { renderSarif } from "../src/reporter.js";

describe("ciquotaguard", () => {
  it("catches missing timeout, macos 10x cost, missing concurrency cancel, missing cache & long retention", () => {
    const rep = buildDemoReport();
    const rules = new Set(rep.findings.map((f) => f.rule));
    expect(rules.has("CIQ001-MISSING-TIMEOUT")).toBe(true);
    expect(rules.has("CIQ002-MISSING-CONCURRENCY-CANCEL")).toBe(true);
    expect(rules.has("CIQ003-EXPENSIVE-MACOS-RUNNER")).toBe(true);
    expect(rules.has("CIQ004-MISSING-DEPENDENCY-CACHE")).toBe(true);
    expect(rules.has("CIQ005-LONG-ARTIFACT-RETENTION")).toBe(true);
    expect(rules.has("CIQ006-FULL-GIT-HISTORY-CLONE")).toBe(true);
    expect(JSON.parse(renderSarif(rep)).version).toBe("2.1.0");
  });
});
