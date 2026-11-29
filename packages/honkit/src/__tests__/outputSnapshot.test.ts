import fs from "fs";
import path from "path";
import {
    compareWithSnapshotDirectory,
    FILE_LIST_NAME,
    hasMismatch,
    readOutputDirectory
} from "@honkit/internal-test-utils";
import { createTmpDirWithRealPath } from "../fs/tmpdir";

describe("output snapshot", () => {
    let tmpDir: string;
    let outputDir: string;
    let snapshotDir: string;

    const writeOutput = (filePath: string, content: string) => {
        const absolutePath = path.join(outputDir, filePath);
        fs.mkdirSync(path.dirname(absolutePath), { recursive: true });
        fs.writeFileSync(absolutePath, content);
    };
    const read = () =>
        readOutputDirectory({
            outputDir,
            includeContent: (filePath) => filePath.endsWith(".html"),
            normalize: (_filePath, content) => content.replace(/time:\d+/, "time:<TIME>")
        });

    beforeEach(() => {
        tmpDir = createTmpDirWithRealPath("honkit-output-snapshot-");
        outputDir = path.join(tmpDir, "output");
        snapshotDir = path.join(tmpDir, "snapshot");
        writeOutput("index.html", "<p>time:1</p>\r\n");
        writeOutput("dir/page.html", "<p>page</p>\n");
        writeOutput("image.png", "binary");
        compareWithSnapshotDirectory({ actual: read(), snapshotDir, update: "all" });
    });
    afterEach(() => {
        fs.rmSync(tmpDir, { recursive: true, force: true });
    });

    it("when the snapshot is written, it has the file list and the normalized content", () => {
        expect(fs.readFileSync(path.join(snapshotDir, FILE_LIST_NAME), "utf-8")).toBe(
            "dir/page.html\nimage.png\nindex.html\n"
        );
        expect(fs.readFileSync(path.join(snapshotDir, "index.html"), "utf-8")).toBe("<p>time:<TIME></p>\n");
        expect(fs.existsSync(path.join(snapshotDir, "image.png"))).toBe(false);
    });

    it("when only a normalized value changes, there is no mismatch", () => {
        writeOutput("index.html", "<p>time:2</p>\n");
        const { mismatch, written } = compareWithSnapshotDirectory({ actual: read(), snapshotDir, update: "none" });
        expect(written).toBe(false);
        expect(hasMismatch(mismatch)).toBe(false);
    });

    it("when the content of a file changes, the file is reported as changed", () => {
        writeOutput("dir/page.html", "<p>changed</p>\n");
        const { mismatch } = compareWithSnapshotDirectory({ actual: read(), snapshotDir, update: "none" });
        expect(mismatch).toEqual({
            added: [],
            removed: [],
            changed: [{ filePath: "dir/page.html", expected: "<p>page</p>\n", actual: "<p>changed</p>\n" }]
        });
    });

    it("when a compared file is added or removed, the file and the file list are reported", () => {
        writeOutput("new.html", "<p>new</p>\n");
        fs.rmSync(path.join(outputDir, "dir/page.html"));
        const { mismatch } = compareWithSnapshotDirectory({ actual: read(), snapshotDir, update: "none" });
        expect(mismatch.added).toEqual(["new.html"]);
        expect(mismatch.removed).toEqual(["dir/page.html"]);
        expect(mismatch.changed.map((file) => file.filePath)).toEqual([FILE_LIST_NAME]);
    });

    it("when a file whose content is not compared is removed, the file list is reported as changed", () => {
        fs.rmSync(path.join(outputDir, "image.png"));
        const { mismatch } = compareWithSnapshotDirectory({ actual: read(), snapshotDir, update: "none" });
        expect(mismatch.changed.map((file) => file.filePath)).toEqual([FILE_LIST_NAME]);
    });

    it('when the mode is "new" and the snapshot exists, the snapshot is not overwritten', () => {
        writeOutput("dir/page.html", "<p>changed</p>\n");
        const { written, mismatch } = compareWithSnapshotDirectory({ actual: read(), snapshotDir, update: "new" });
        expect(written).toBe(false);
        expect(hasMismatch(mismatch)).toBe(true);
    });

    it('when the mode is "all", the files that the build does not write anymore are removed from the snapshot', () => {
        fs.rmSync(path.join(outputDir, "dir/page.html"));
        const { written } = compareWithSnapshotDirectory({ actual: read(), snapshotDir, update: "all" });
        expect(written).toBe(true);
        expect(fs.existsSync(path.join(snapshotDir, "dir/page.html"))).toBe(false);
    });
});
