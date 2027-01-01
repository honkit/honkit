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
    return runCommand(["build", getFixtureDir(fixtureName), outputDir, "--log=warn", ...args], {
        // The plugins are resolved from the working directory too, so use a directory without node_modules
        cwd: tmpDir,
        outputDir,
        tmpDir
    });
}

/**
 * Run `honkit <command> . ...args` as a child process in a copy of a fixture book.
 * Use it for a command that changes the files of the book. `outputDir` is the copy of the book.
 */
export function runCommandInFixtureCopy(command: string, fixtureName: string, args: string[] = []): Promise<CliResult> {
    const tmpDir = createTmpDirWithRealPath("honkit-integration-cli-");
    const bookDir = path.join(tmpDir, "book");
    fs.cpSync(getFixtureDir(fixtureName), bookDir, { recursive: true });
    return runCommand([command, ".", ...args], { cwd: bookDir, outputDir: bookDir, tmpDir });
}

/**
 * Run `honkit <format> <fixture> <tmpDir>/_book/book.<format> ...args` as a child process.
 * `format` is pdf, epub or mobi. `env` is added to the environment of the command, for example a `PATH`
 * that finds a fake `ebook-convert`. `outputDir` is the directory of the ebook file.
 */
export function runEbookCommand(
    format: "pdf" | "epub" | "mobi",
    fixtureName: string,
    options: { args?: string[]; env?: NodeJS.ProcessEnv } = {}
): Promise<CliResult> {
    const tmpDir = createTmpDirWithRealPath("honkit-integration-cli-");
    const outputDir = path.join(tmpDir, "_book");
    fs.mkdirSync(outputDir);
    const outputFile = path.join(outputDir, `book.${format}`);
    return runCommand([format, getFixtureDir(fixtureName), outputFile, "--log=warn", ...(options.args ?? [])], {
        cwd: tmpDir,
        outputDir,
        tmpDir,
        env: options.env
    });
}

function runCommand(
    args: string[],
    options: { cwd: string; outputDir: string; tmpDir: string; env?: NodeJS.ProcessEnv }
): Promise<CliResult> {
    const { cwd, outputDir, tmpDir, env } = options;
    const cleanup = () => fs.rmSync(tmpDir, { recursive: true, force: true });
    return new Promise((resolve, reject) => {
        const child = spawn(process.execPath, [binPath, ...args], {
            cwd,
            env: { ...process.env, ...env },
            stdio: ["ignore", "pipe", "pipe"]
        });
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
