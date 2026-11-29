import fs from "fs";
import path from "path";
import { diff } from "jest-diff";
import {
    compareWithSnapshotDirectory,
    hasMismatch,
    normalizeHtml,
    normalizeJson,
    readOutputDirectory,
    SnapshotMismatch,
    SnapshotUpdateMode
} from "@honkit/internal-test-utils";
import { run } from "../../../bin";
import { createTmpDirWithRealPath } from "../../../fs/tmpdir";

const integrationDir = path.join(__dirname, "..");

export const getFixtureDir = (fixtureName: string) => path.join(integrationDir, "__fixtures__", fixtureName);
export const getSnapshotDir = (snapshotName: string) => path.join(integrationDir, "__snapshots__", snapshotName);

export type BuildResult = {
    outputDir: string;
    /**
     * Remove the output directory
     */
    cleanup: () => void;
};

/**
 * A fixture can have plugins in `_node_modules/`.
 * Git ignores `node_modules/`, so the book is copied and the directory is renamed for the build.
 */
function prepareBookDir(fixtureName: string, tmpDir: string): string {
    const fixtureDir = getFixtureDir(fixtureName);
    if (!fs.existsSync(path.join(fixtureDir, "_node_modules"))) {
        return fixtureDir;
    }
    const bookDir = path.join(tmpDir, "book");
    fs.cpSync(fixtureDir, bookDir, { recursive: true });
    fs.renameSync(path.join(bookDir, "_node_modules"), path.join(bookDir, "node_modules"));
    return bookDir;
}

/**
 * Build a fixture book with the `honkit build` command into a temporary directory.
 *
 * An integration test checks only the input (the book) and the output (the files),
 * so that it keeps working when the implementation or a dependency is replaced.
 */
export async function buildFixture(fixtureName: string, options: { args?: string[] } = {}): Promise<BuildResult> {
    const tmpDir = createTmpDirWithRealPath("honkit-integration-");
    const outputDir = path.join(tmpDir, "_book");
    const cleanup = () => fs.rmSync(tmpDir, { recursive: true, force: true });
    try {
        const bookDir = prepareBookDir(fixtureName, tmpDir);
        // --reload: do not reuse the page cache of another test
        // --log=warn: keep the test output small
        const args = ["build", bookDir, outputDir, "--reload", "--log=warn", ...(options.args ?? [])];
        await run([process.argv[0], "honkit", ...args]);
    } catch (error) {
        cleanup();
        throw error;
    }
    return { outputDir, cleanup };
}

/**
 * The theme and the plugins copy their assets into `gitbook/`.
 * Their content belongs to the tests of each package, so only their file names are recorded here.
 */
const isCopiedAsset = (filePath: string) => filePath.startsWith("gitbook/") || /\/gitbook\//.test(filePath);
const isHtml = (filePath: string) => filePath.endsWith(".html");
const isJson = (filePath: string) => filePath.endsWith(".json");

/**
 * `jest -u` updates the snapshot directory, like the snapshot of `toMatchSnapshot()`.
 * Jest does not expose the mode as a public API, so read it from the snapshot state.
 */
function getUpdateMode(): SnapshotUpdateMode {
    const snapshotState = (expect.getState() as { snapshotState?: { _updateSnapshot?: SnapshotUpdateMode } })
        .snapshotState;
    return snapshotState?._updateSnapshot ?? "none";
}

function formatMismatch(snapshotName: string, mismatch: SnapshotMismatch): string {
    const lines = [
        `The output of the build does not match the snapshot directory "${snapshotName}".`,
        `If the change is intended, run "pnpm run updateSnapshot" and commit the snapshot files.`,
        ""
    ];
    mismatch.added.forEach((filePath) => lines.push(`+ added:   ${filePath}`));
    mismatch.removed.forEach((filePath) => lines.push(`- removed: ${filePath}`));
    mismatch.changed.forEach(({ filePath, expected, actual }) => {
        lines.push(`! changed: ${filePath}`, diff(expected, actual, { expand: false, contextLines: 3 }) ?? "", "");
    });
    return lines.join("\n");
}

/**
 * Compare the whole output directory with `__snapshots__/<snapshotName>/`.
 *
 * - The file list has every file, so an added or removed file fails the test
 * - The content of HTML and JSON files is compared
 */
export function expectOutputToMatchSnapshot(outputDir: string, snapshotName: string): void {
    const actual = readOutputDirectory({
        outputDir,
        includeContent: (filePath) => !isCopiedAsset(filePath) && (isHtml(filePath) || isJson(filePath)),
        normalize: (filePath, content) => (isHtml(filePath) ? normalizeHtml(content) : normalizeJson(content))
    });
    const { mismatch } = compareWithSnapshotDirectory({
        actual,
        snapshotDir: getSnapshotDir(snapshotName),
        update: getUpdateMode()
    });
    if (hasMismatch(mismatch)) {
        throw new Error(formatMismatch(snapshotName, mismatch));
    }
}
