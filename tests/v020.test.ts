import { describe, expect, it } from "vitest";
import { lintCiWorkflow } from "../src/auditor.js";

describe("ciquotaguard v0.2.0 rules", () => {
  it("flags CIQ007-EXPENSIVE-WINDOWS-RUNNER and CIQ008-NPM-INSTALL-SLOWER-IN-CI", () => {
    const yml = "jobs:\n  test:\n    timeout-minutes: 10\n    runs-on: windows-latest\n    steps:\n      - run: npm install\n";
    const f = lintCiWorkflow(yml, "ci.yml");
    expect(f.some((x) => x.rule === "CIQ007-EXPENSIVE-WINDOWS-RUNNER")).toBe(true);
    expect(f.some((x) => x.rule === "CIQ008-NPM-INSTALL-SLOWER-IN-CI")).toBe(true);
  });
});
