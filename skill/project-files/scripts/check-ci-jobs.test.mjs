import assert from "node:assert/strict";
import { test } from "node:test";
import { findCiJobProblems } from "./check-ci-jobs.mjs";

const PARTS = [{ name: "shop", folder: "apps/shop" }, { name: "orders", folder: "apps/orders" }];
const WORKFLOW = `name: PR checks
on:
  push:
    branches: [main]

jobs:
  # A comment
  shop:
    runs-on: ubuntu-latest
    steps:
      - run: apps/shop/check-all.sh

  orders:
    runs-on: ubuntu-latest
    steps:
      - run: apps/orders/check-all.sh

  process-checks:
    steps:
      - run: scripts/check-process.sh

  secret-scan:
    steps:
      - run: scripts/scan-for-secrets.sh --history

  all-checks-passed: # the final job
    if: always()
    needs: [shop, orders, process-checks, secret-scan]
    steps:
      - env:
          RESULTS: \${{ join(needs.*.result, ' ') }}
        run: exit 1
`;

/** The problems after replacing text in the workflow, which must be there. */
const problemsAfter = (oldText, newText) => {
  assert.ok(WORKFLOW.includes(oldText), oldText);
  return findCiJobProblems(WORKFLOW.replace(oldText, newText), PARTS);
};
const assertOnlyProblem = (problems, expected) => {
  assert.equal(problems.length, 1, problems.join("\n"));
  assert.match(problems[0], expected);
};
const jobText = (name) => WORKFLOW.match(new RegExp(`  ${name}:\\n(?: {4}.*\\n)+`))[0];

test("accepts a workflow where every job counts, also with other line endings or a key after the jobs", () => {
  assert.deepEqual(findCiJobProblems(WORKFLOW, PARTS), []);
  assert.deepEqual(findCiJobProblems(WORKFLOW.replaceAll("\n", "\r\n"), PARTS), []);
  assert.deepEqual(findCiJobProblems(`${WORKFLOW}\ndefaults:\n  run:\n    shell: bash\n`, PARTS), []);
  assert.deepEqual(problemsAfter("if: always()", "if: ${{ always() }}"), []);
});

test("reports a job that's missing, or only commented out", () => {
  for (const name of ["shop", "process-checks", "secret-scan"]) {
    const problems = problemsAfter(jobText(name), "");
    assert.ok(problems.includes(`there's no job "${name}"`), problems.join("\n"));
    assert.ok(problems.some((problem) => problem.includes(`names "${name}", which isn't a job`)));
  }
  assert.ok(problemsAfter(jobText("shop"), jobText("shop").replace(/^/gm, "#")).includes(`there's no job "shop"`));
  assertOnlyProblem(findCiJobProblems(WORKFLOW.slice(0, WORKFLOW.indexOf("  all-checks-passed")), PARTS), /no job "all-checks-passed"/);
});

test("reports a job that doesn't run its own command", () => {
  assertOnlyProblem(problemsAfter("apps/orders/check-all.sh", "apps/shop/check-all.sh"), /"orders" needs a step with exactly "run: apps\/orders\/check-all\.sh"/);
  assertOnlyProblem(problemsAfter("- run: scripts/check-process.sh", "# - run: scripts/check-process.sh"), /"process-checks" needs a step/);
  assertOnlyProblem(problemsAfter("--history", "--staged"), /"secret-scan" needs a step/);
  assertOnlyProblem(problemsAfter("needs.*.result", "needs.shop.result"), /doesn't look at the other jobs' results/);
});

test("reports a command that's only named, can be skipped, or whose failure is ignored", () => {
  const step = "- run: apps/shop/check-all.sh";
  for (const newStep of [
    "- name: Run apps/shop/check-all.sh\n        run: npm test",
    "- run: apps/shop/check-all.sh || true",
    "- if: false\n        run: apps/shop/check-all.sh",
    "- run: apps/shop/check-all.sh\n        if: github.actor == 'me'",
  ]) {
    assertOnlyProblem(problemsAfter(step, newStep), /"shop" needs a step/);
  }
  assert.deepEqual(problemsAfter(step, "- if: runner.debug\n        run: env\n      - name: Check\n        run: apps/shop/check-all.sh"), []);
});

test("reports a job that the final one doesn't wait for, also one that isn't a part's", () => {
  assertOnlyProblem(problemsAfter("[shop, orders,", "[shop,"), /"orders" is missing from the "needs"/);
  assertOnlyProblem(problemsAfter("  secret-scan:\n", "  deploy:\n    steps: []\n\n  secret-scan:\n"), /"deploy" is missing from the "needs"/);
});

test("reports a final job that GitHub can skip", () => {
  assertOnlyProblem(problemsAfter("    if: always()\n", ""), /lacks "if: always\(\)"/);
  assertOnlyProblem(problemsAfter("if: always()", "if: success()"), /lacks "if: always\(\)"/);
});

test("reports continue-on-error, on a job or a step", () => {
  assertOnlyProblem(problemsAfter("  shop:\n", "  shop:\n    continue-on-error: true\n"), /"shop" uses continue-on-error/);
  assertOnlyProblem(problemsAfter("- run: apps/shop/check-all.sh", "- continue-on-error: true\n        run: apps/shop/check-all.sh"), /"shop" uses continue-on-error/);
  assert.deepEqual(problemsAfter("  shop:\n", "  shop:\n    continue-on-error: false\n"), []);
});

test("says what it expected when it can't read the layout", () => {
  assertOnlyProblem(findCiJobProblems("name: PR checks\n", PARTS), /found no jobs; expected/);
  assertOnlyProblem(problemsAfter("[shop, orders, process-checks, secret-scan]", "\n      - shop"), /no readable "needs"; expected one line/);
  assert.ok(problemsAfter("  shop:\n", '  "shop":\n').some((problem) => /can't read ""shop":"; expected/.test(problem)));
});
