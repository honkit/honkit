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
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";

const TEST_DIR = "packages/honkit/src/__tests__/integration";
const LIST = `${TEST_DIR}/__fixtures__/hostile-inputs.ts`;

const { values } = parseArgs({ options: { base: { type: "string" }, head: { type: "string" } } });
const base = path.resolve(values.base);
const head = path.resolve(values.head);

/** Every entry of the list: its content without the name, so that a renamed entry is not a new one -> the name of its test */
async function readList(checkout) {
    // The list has only types and data, so Node.js can import it as it is
    const { hostileInputs } = await import(pathToFileURL(path.join(checkout, LIST)).href);
    const entries = Object.entries(hostileInputs).flatMap(([group, inputs]) =>
        inputs.map(({ name, ...content }) => [
            JSON.stringify(content, (_, value) => (value instanceof RegExp ? String(value) : value)),
            `hostile inputs ${group} ${name}: ${content.result}`
        ])
    );
    return new Map(entries);
}

/** Run the tests of the list in a checkout: the name of each test -> whether it passed */
function runList(checkout) {
    const outputFile = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "hostile-inputs-")), "result.json");
    const packageDir = path.join(checkout, "packages/honkit");
    const vitest = path.join(packageDir, "node_modules/vitest/vitest.mjs");
    const args = ["run", "--project", "integration", "hostile-inputs", "--reporter=json", `--outputFile=${outputFile}`];
    // The exit code is not checked: a failed test is a normal result here
    spawnSync(process.execPath, [vitest, ...args], { cwd: packageDir, stdio: "ignore" });
    const tests = JSON.parse(fs.readFileSync(outputFile, "utf8")).testResults.flatMap((file) => file.assertionResults);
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
} else {
    const known = await readList(base);
    const added = [...(await readList(head))].filter(([content]) => !known.has(content)).map(([, name]) => name);
    if (added.length === 0) {
        report(["This pull request adds no entry."]);
    } else {
        fs.cpSync(path.join(head, TEST_DIR), path.join(base, TEST_DIR), { recursive: true });
        const passed = runList(base);
        const missing = added.filter((name) => !passed.has(name));
        if (missing.length > 0) {
            throw new Error(`These tests did not run:\n${missing.join("\n")}`);
        }
        report([
            `${added.length} new or changed entries.`,
            "",
            ...added.map(
                (name) =>
                    `- ${passed.get(name) ? "❌ already works without this pull request" : "✅ fails without this pull request"}: ${name}`
            )
        ]);
        if (added.some((name) => passed.get(name))) {
            console.error(`An entry has to fail without the fix. See "Hostile inputs" in ${TEST_DIR}/README.md`);
            process.exitCode = 1;
        }
    }
}
