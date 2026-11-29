import path from "path";
import fs from "fs";
import { run } from "../../bin";
import { createTmpDirWithRealPath } from "../../fs/tmpdir";
import { disableProfile, type ProfileReport } from "../../utils/profile";

vi.setConfig({ testTimeout: 60000 });

/**
 * Integration tests for `honkit build --profile`
 */
describe("build --profile", () => {
    let tempDir: string;

    beforeEach(() => {
        tempDir = createTmpDirWithRealPath("honkit-build-profile-test-");
        fs.writeFileSync(path.join(tempDir, "README.md"), "# Intro\n\nSee [Chapter 1](chapter-1.md).\n");
        fs.writeFileSync(path.join(tempDir, "chapter-1.md"), "# Chapter 1\n\n```js\nconsole.log(1);\n```\n");
        fs.mkdirSync(path.join(tempDir, "part"));
        fs.writeFileSync(path.join(tempDir, "part", "chapter-2.md"), "# Chapter 2\n\n{{ book.title }}\n");
        fs.writeFileSync(
            path.join(tempDir, "SUMMARY.md"),
            `# Summary

* [Introduction](README.md)
* [Chapter 1](chapter-1.md)
    * [Chapter 2](part/chapter-2.md)
`
        );
    });

    afterEach(() => {
        disableProfile();
        vi.restoreAllMocks();
        fs.rmSync(tempDir, { recursive: true, force: true });
    });

    function readOutput(outputDir: string): Record<string, string> {
        const result: Record<string, string> = {};
        for (const name of ["index.html", "chapter-1.html", "part/chapter-2.html"]) {
            result[name] = fs.readFileSync(path.join(outputDir, name), "utf-8");
        }
        return result;
    }

    it("when --profile-output is given, writes a JSON report with phases, pages and helpers", async () => {
        const outputDir = path.join(tempDir, "_book");
        const profileFile = path.join(tempDir, "profile", "result.json");
        const write = vi.spyOn(process.stdout, "write").mockImplementation(() => true);
        await run([
            process.argv[0],
            "honkit",
            "build",
            tempDir,
            outputDir,
            "--reload",
            "--log",
            "error",
            "--profile-output",
            profileFile
        ]);
        const report: ProfileReport = JSON.parse(fs.readFileSync(profileFile, "utf-8"));
        expect(report.version).toBe(1);
        expect(report.pageCount).toBe(3);
        expect(report.phases.map((entry) => entry.name)).toEqual(
            expect.arrayContaining(["parse.book", "output.preparePlugins", "output.generatePages", "hook.finish"])
        );
        expect(report.pages.map((entry) => entry.name).sort()).toEqual([
            "README.md",
            "chapter-1.md",
            "part/chapter-2.md"
        ]);
        expect(report.render.map((entry) => entry.name)).toEqual(
            expect.arrayContaining(["template", "parse", "layout", "write"])
        );
        const getPageByPath = report.helpers.find((entry) => entry.name === "getPageByPath");
        expect(getPageByPath?.count).toBeGreaterThan(0);
        expect(report.hooks.some((entry) => entry.name.endsWith(" page"))).toBe(true);
        // --profile-output also prints the tables
        const printed = write.mock.calls.map(([chunk]) => String(chunk)).join("");
        expect(printed).toContain("honkit profile:");
        expect(printed).toContain("output.generatePages");
    });

    it("when --profile is given, the output files are the same as a normal build", async () => {
        const normalDir = path.join(tempDir, "_normal");
        const profiledDir = path.join(tempDir, "_profiled");
        vi.spyOn(process.stdout, "write").mockImplementation(() => true);
        await run([process.argv[0], "honkit", "build", tempDir, normalDir, "--reload", "--log", "error"]);
        disableProfile();
        await run([process.argv[0], "honkit", "build", tempDir, profiledDir, "--reload", "--log", "error", "--profile"]);
        expect(readOutput(profiledDir)).toEqual(readOutput(normalDir));
    });

    it("when the book has languages, names pages with the language", async () => {
        const bookDir = path.join(tempDir, "multilingual");
        for (const language of ["en", "ja"]) {
            fs.mkdirSync(path.join(bookDir, language), { recursive: true });
            fs.writeFileSync(path.join(bookDir, language, "README.md"), `# ${language}\n`);
            fs.writeFileSync(path.join(bookDir, language, "SUMMARY.md"), "# Summary\n\n* [Intro](README.md)\n");
        }
        fs.writeFileSync(path.join(bookDir, "LANGS.md"), "# Languages\n\n* [English](en/)\n* [日本語](ja/)\n");
        const profileFile = path.join(tempDir, "multilingual-profile.json");
        vi.spyOn(process.stdout, "write").mockImplementation(() => true);
        await run([
            process.argv[0],
            "honkit",
            "build",
            bookDir,
            path.join(tempDir, "_multilingual"),
            "--reload",
            "--log",
            "error",
            "--profile-output",
            profileFile
        ]);
        const report: ProfileReport = JSON.parse(fs.readFileSync(profileFile, "utf-8"));
        expect(report.pages.map((entry) => entry.name).sort()).toEqual(["en/README.md", "ja/README.md"]);
    });
});
