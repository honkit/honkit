import fs from "fs";
import path from "path";
import { diff } from "@vitest/utils/diff";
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
 * Build a fixture book with the `honkit build` command into a temporary directory.
 *
 * An integration test checks only the input (the book) and the output (the files),
 * so that it keeps working when the implementation or a dependency is replaced.
 */
export function buildFixture(fixtureName: string, options: { args?: string[] } = {}): Promise<BuildResult> {
    return buildBookDir(getFixtureDir(fixtureName), createTmpDirWithRealPath("honkit-integration-"), options);
}

/**
 * Build a book that is written in the test: the keys are the paths of the files, the values are their content.
 * Use it for many small books that differ in a few characters. Use a fixture for the other books.
 */
export function buildBook(files: Record<string, string>, options: { args?: string[] } = {}): Promise<BuildResult> {
    const tmpDir = createTmpDirWithRealPath("honkit-integration-");
    const bookDir = path.join(tmpDir, "book");
    for (const [filePath, content] of Object.entries(files)) {
        const absolutePath = path.join(bookDir, filePath);
        fs.mkdirSync(path.dirname(absolutePath), { recursive: true });
        fs.writeFileSync(absolutePath, content);
    }
    return buildBookDir(bookDir, tmpDir, options);
}

async function buildBookDir(bookDir: string, tmpDir: string, options: { args?: string[] }): Promise<BuildResult> {
    const outputDir = path.join(tmpDir, "_book");
    // --reload: do not reuse the page cache of another test
    // --log=warn: keep the test output small
    const args = ["build", bookDir, outputDir, "--reload", "--log=warn", ...(options.args ?? [])];
    try {
        await run([process.argv[0], "honkit", ...args]);
    } catch (error) {
        // Pages are generated at the same time. The build fails with the first error, while other pages are still written,
        // so the directory can get a new file while it is removed (ENOTEMPTY).
        await fs.promises.rm(tmpDir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
        throw error;
    }
    return {
        outputDir,
        cleanup: () => fs.rmSync(tmpDir, { recursive: true, force: true })
    };
}

/**
 * The theme and the plugins copy their assets into `gitbook/`.
 * Their content belongs to the tests of each package, so only their file names are recorded here.
 */
const isCopiedAsset = (filePath: string) => filePath.startsWith("gitbook/") || /\/gitbook\//.test(filePath);
const isHtml = (filePath: string) => filePath.endsWith(".html");
const isJson = (filePath: string) => filePath.endsWith(".json");

/**
 * `vitest -u` updates the snapshot directory, like the snapshot of `toMatchSnapshot()`.
 * Read the mode from the snapshot state of the running test file.
 * In CI, Vitest uses "none", so a missing snapshot directory fails the test.
 */
function getUpdateMode(): SnapshotUpdateMode {
    return expect.getState().snapshotState?.snapshotUpdateState ?? "none";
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

export type ExpectOutputOptions = {
    /**
     * Output files whose content is not compared. They are still recorded in the file list.
     * Use it for a large generated file whose content another fixture already covers.
     */
    ignoreContentOf?: string[];
};

/**
 * Compare the whole output directory with `__snapshots__/<snapshotName>/`.
 *
 * - The file list has every file, so an added or removed file fails the test
 * - The content of HTML and JSON files is compared
 */
export function expectOutputToMatchSnapshot(
    outputDir: string,
    snapshotName: string,
    options: ExpectOutputOptions = {}
): void {
    const ignoreContentOf = new Set(options.ignoreContentOf ?? []);
    const actual = readOutputDirectory({
        outputDir,
        includeContent: (filePath) =>
            !isCopiedAsset(filePath) && !ignoreContentOf.has(filePath) && (isHtml(filePath) || isJson(filePath)),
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
