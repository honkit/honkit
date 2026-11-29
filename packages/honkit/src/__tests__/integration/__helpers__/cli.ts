import fs from "fs";
import path from "path";
import { spawn } from "child_process";
import { createTmpDirWithRealPath } from "../../../fs/tmpdir";
import { getFixtureDir } from "./integration";

/**
 * The published command. `pnpm run build` creates `lib/` before the tests run.
 */
const binPath = path.resolve(__dirname, "../../../../bin/honkit.js");

export type CliResult = {
    exitCode: number | null;
    stdout: string;
    stderr: string;
    /**
     * The output directory that was passed to the command. It may not exist.
     */
    outputDir: string;
    /**
     * Remove the temporary directory
     */
    cleanup: () => void;
};

/**
 * Run `honkit build <fixture> <outputDir> ...args` as a child process.
 *
 * Use it to check what users see when a build fails: the exit code and the message.
 * `buildFixture()` runs the command in the test process, so it can not check the exit code.
 */
export function runBuildCommand(fixtureName: string, args: string[] = []): Promise<CliResult> {
    const tmpDir = createTmpDirWithRealPath("honkit-integration-cli-");
    const outputDir = path.join(tmpDir, "_book");
    const cleanup = () => fs.rmSync(tmpDir, { recursive: true, force: true });
    return new Promise((resolve, reject) => {
        const child = spawn(
            process.execPath,
            [binPath, "build", getFixtureDir(fixtureName), outputDir, "--log=warn", ...args],
            {
                // The plugins are resolved from the working directory too, so use a directory without node_modules
                cwd: tmpDir,
                stdio: ["ignore", "pipe", "pipe"]
            }
        );
        let stdout = "";
        let stderr = "";
        child.stdout.on("data", (data) => {
            stdout += data.toString();
        });
        child.stderr.on("data", (data) => {
            stderr += data.toString();
        });
        child.on("error", (error) => {
            cleanup();
            reject(error);
        });
        child.on("close", (exitCode) => {
            resolve({ exitCode, stdout, stderr, outputDir, cleanup });
        });
    });
}

/**
 * The first line of the message, without the stack trace.
 * The fixture directory is replaced with `<fixture>`, and the path separator with `/`.
 */
export function getErrorSummary(result: CliResult, fixtureName: string): string {
    const firstLine = result.stderr.split(/\r?\n/).find((line) => line.trim() !== "") ?? "";
    return firstLine.split(getFixtureDir(fixtureName)).join("<fixture>").replace(/\\/g, "/");
}

/**
 * Every file in the output directory. An empty list when the directory does not exist.
 */
export function listOutputFiles(outputDir: string): string[] {
    if (!fs.existsSync(outputDir)) {
        return [];
    }
    return fs
        .readdirSync(outputDir, { recursive: true, withFileTypes: true })
        .filter((entry) => entry.isFile())
        .map((entry) => path.relative(outputDir, path.join(entry.parentPath, entry.name)).replace(/\\/g, "/"))
        .sort();
}
