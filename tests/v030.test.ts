import { describe, expect, it } from "vitest";
import { estimateWorkflowMonthlyBill } from "../src/auditor.js";

describe("ciquotaguard v0.3.0 monthly runner bill estimator", () => {
  it("estimates 10x macOS runner cost and Ubuntu savings accurately", () => {
    const macYaml = "jobs:\n  build:\n    runs-on: macos-latest\n";
    const est = estimateWorkflowMonthlyBill(macYaml, 200, 5);
    expect(est.runnerMultiplier).toBe(10);
    expect(est.monthlyBillableMinutes).toBe(10000);
    expect(est.monthlyUsd).toBe(80);
    expect(est.ubuntuAlternativeUsd).toBe(8);
    expect(est.potentialMonthlySavingsUsd).toBe(72);
  });
});
