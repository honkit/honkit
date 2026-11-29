import fs from "fs";
import path from "path";

/**
 * Name of the snapshot file that lists every file of the output directory.
 * It makes a test fail when a build starts or stops writing a file,
 * including the files whose content is not compared.
 */
export const FILE_LIST_NAME = "__files__.txt";

/**
 * - "all": write the snapshot directory from the actual output (`vitest -u`)
 * - "new": write it only when the snapshot directory does not exist yet
 * - "none": never write (CI)
 */
export type SnapshotUpdateMode = "all" | "new" | "none";

export type OutputSnapshot = Map<string, string>;

export type ReadOutputDirectoryOptions = {
    /**
     * Directory that the build wrote to
     */
    outputDir: string;
    /**
     * Return true to compare the content of the file.
     * A file that returns false is only recorded in the file list.
     * `filePath` is relative to `outputDir` and uses "/" on every OS.
     */
    includeContent: (filePath: string) => boolean;
    /**
     * Replace the parts that differ between builds, such as the build time
     */
    normalize?: (filePath: string, content: string) => string;
};

export type SnapshotMismatch = {
    /**
     * Files that the build wrote but the snapshot does not have
     */
    added: string[];
    /**
     * Files that the snapshot has but the build did not write
     */
    removed: string[];
    /**
     * Files whose content differs
     */
    changed: { filePath: string; expected: string; actual: string }[];
};

export type CompareResult = {
    /**
     * true when the snapshot directory was written during this call
     */
    written: boolean;
    mismatch: SnapshotMismatch;
};

const toPosixPath = (filePath: string) => filePath.split(path.sep).join("/");

// Sort by code unit, not by locale, so that the order is the same on every OS
const compareString = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

// Git on Windows may check out text files with CRLF
const normalizeNewline = (content: string) => content.replace(/\r\n/g, "\n");

function listFiles(baseDir: string): string[] {
    const results: string[] = [];
    const walk = (dir: string) => {
        for (const dirent of fs.readdirSync(dir, { withFileTypes: true })) {
            const filePath = path.join(dir, dirent.name);
            if (dirent.isDirectory()) {
                walk(filePath);
            } else {
                results.push(toPosixPath(path.relative(baseDir, filePath)));
            }
        }
    };
    if (fs.existsSync(baseDir)) {
        walk(baseDir);
    }
    return results.sort(compareString);
}

/**
 * Read an output directory as a snapshot.
 *
 * The snapshot has one entry per compared file, and a file list (`__files__.txt`)
 * that has every file of the directory.
 */
export function readOutputDirectory({
    outputDir,
    includeContent,
    normalize = (_filePath, content) => content
}: ReadOutputDirectoryOptions): OutputSnapshot {
    const snapshot: OutputSnapshot = new Map();
    const filePaths = listFiles(outputDir);
    if (filePaths.includes(FILE_LIST_NAME)) {
        throw new Error(`The output directory has "${FILE_LIST_NAME}". It conflicts with the file list.`);
    }
    snapshot.set(FILE_LIST_NAME, `${filePaths.join("\n")}\n`);
    for (const filePath of filePaths) {
        if (!includeContent(filePath)) {
            continue;
        }
        const content = fs.readFileSync(path.join(outputDir, filePath), "utf-8");
        snapshot.set(filePath, normalizeNewline(normalize(filePath, normalizeNewline(content))));
    }
    return snapshot;
}

function writeSnapshotDirectory(snapshotDir: string, actual: OutputSnapshot) {
    // Remove the snapshot files that the build does not write anymore
    fs.rmSync(snapshotDir, { recursive: true, force: true });
    for (const [filePath, content] of actual) {
        const snapshotFilePath = path.join(snapshotDir, filePath);
        fs.mkdirSync(path.dirname(snapshotFilePath), { recursive: true });
        fs.writeFileSync(snapshotFilePath, content);
    }
}

/**
 * Compare a snapshot with the files of the snapshot directory.
 *
 * A snapshot directory has the same structure as the output directory,
 * so a change of the output is reviewed as a diff of each file.
 */
export function compareWithSnapshotDirectory({
    actual,
    snapshotDir,
    update
}: {
    actual: OutputSnapshot;
    snapshotDir: string;
    update: SnapshotUpdateMode;
}): CompareResult {
    const noMismatch: SnapshotMismatch = { added: [], removed: [], changed: [] };
    if (update === "all" || (update === "new" && !fs.existsSync(snapshotDir))) {
        writeSnapshotDirectory(snapshotDir, actual);
        return { written: true, mismatch: noMismatch };
    }
    const expectedFilePaths = listFiles(snapshotDir);
    const mismatch: SnapshotMismatch = {
        added: [...actual.keys()].filter((filePath) => !expectedFilePaths.includes(filePath)).sort(compareString),
        removed: expectedFilePaths.filter((filePath) => !actual.has(filePath)),
        changed: []
    };
    for (const filePath of expectedFilePaths) {
        const actualContent = actual.get(filePath);
        if (actualContent === undefined) {
            continue;
        }
        const expectedContent = normalizeNewline(fs.readFileSync(path.join(snapshotDir, filePath), "utf-8"));
        if (expectedContent !== actualContent) {
            mismatch.changed.push({ filePath, expected: expectedContent, actual: actualContent });
        }
    }
    return { written: false, mismatch };
}

export function hasMismatch(mismatch: SnapshotMismatch): boolean {
    return mismatch.added.length > 0 || mismatch.removed.length > 0 || mismatch.changed.length > 0;
}
