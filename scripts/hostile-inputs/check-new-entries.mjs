/**
 * Check that every entry that a pull request adds to `__fixtures__/hostile-inputs.ts` is a real bug:
 * the test of the entry has to fail with the code of the base branch.
 * (That it passes with the code of the pull request is checked by the integration tests.)
 *
 * Usage: node scripts/hostile-inputs/check-new-entries.mjs --base <dir> --head <dir>
 * Both directories are checkouts with installed and built packages.
 * The test files of the base checkout are replaced with the ones of the head checkout.
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { parseArgs } from "node:util";

const TEST_DIR = "packages/honkit/src/__tests__/integration";
const LIST = `${TEST_DIR}/__fixtures__/hostile-inputs.ts`;

const { values } = parseArgs({ options: { base: { type: "string" }, head: { type: "string" } } });
const base = path.resolve(values.base);
const head = path.resolve(values.head);

/** Run the tests of the list in a checkout: the name of each test -> whether it passed */
function runList(checkout) {
    const outputFile = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "hostile-inputs-")), "result.json");
    const packageDir = path.join(checkout, "packages/honkit");
    const vitest = path.join(packageDir, "node_modules/vitest/vitest.mjs");
    const args = ["run", "--project", "integration", "hostile-inputs", "--reporter=json", `--outputFile=${outputFile}`];
    // The exit code is not checked: a failed test is a normal result here
    spawnSync(process.execPath, [vitest, ...args], { cwd: packageDir, stdio: "ignore" });
    const tests = JSON.parse(fs.readFileSync(outputFile, "utf8")).testResults.flatMap((file) => file.assertionResults);
    if (tests.length === 0) {
        throw new Error(`The tests of the list did not run in ${checkout}`);
    }
    return new Map(tests.map((test) => [test.fullName, test.status === "passed"]));
}

function report(lines) {
    const text = ["## Hostile inputs", "", ...lines, ""].join("\n");
    console.log(text);
    if (process.env.GITHUB_STEP_SUMMARY) {
        fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, text);
    }
}

if (!fs.existsSync(path.join(base, LIST))) {
    report(["The base branch does not have the list yet, so there is nothing to compare."]);
} else if (fs.readFileSync(path.join(base, LIST), "utf8") === fs.readFileSync(path.join(head, LIST), "utf8")) {
    report(["This pull request does not change the list."]);
} else {
    const known = runList(base);
    fs.cpSync(path.join(head, TEST_DIR), path.join(base, TEST_DIR), { recursive: true });
    const result = runList(base);
    const added = [...result].filter(([name]) => !known.has(name));
    const notBugs = added.filter(([, passed]) => passed);
    report([
        `${added.length} new entries.`,
        "",
        ...added.map(
            ([name, passed]) =>
                `- ${passed ? "❌ already works without this pull request" : "✅ fails without this pull request"}: ${name}`
        )
    ]);
    if (notBugs.length > 0) {
        console.error(`An entry has to fail without the fix. See "Hostile inputs" in ${TEST_DIR}/README.md`);
        process.exitCode = 1;
    }
}
