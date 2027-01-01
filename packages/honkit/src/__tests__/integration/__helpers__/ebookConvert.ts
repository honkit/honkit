import fs from "fs";
import path from "path";
import { createTmpDirWithRealPath } from "../../../fs/tmpdir";

export type FakeEbookConvert = {
    /**
     * Add it to the environment of the command, so that the command finds the fake before calibre
     */
    env: NodeJS.ProcessEnv;
    /**
     * The arguments of the last run
     */
    readArgs: () => string[];
    /**
     * Remove the directory of the fake
     */
    cleanup: () => void;
};

/**
 * Create a fake `ebook-convert` of calibre, so that `honkit pdf` (and epub, mobi) can be tested without calibre.
 * The fake records its arguments and writes an empty ebook file.
 *
 * It is a Node.js script with a shebang, so it runs only on POSIX:
 * HonKit runs ebook-convert without a shell, and Windows does not run a script as a command without a shell.
 */
export function createFakeEbookConvert(): FakeEbookConvert {
    const binDir = createTmpDirWithRealPath("honkit-fake-ebook-convert-");
    const argsFile = path.join(binDir, "args.json");
    const script = `#!${process.execPath}
const fs = require("fs");
const args = process.argv.slice(2);
fs.writeFileSync(${JSON.stringify(argsFile)}, JSON.stringify(args));
// ebook-convert <input> <output> [options]
fs.writeFileSync(args[1], "");
`;
    fs.writeFileSync(path.join(binDir, "ebook-convert"), script, { mode: 0o755 });
    return {
        env: { PATH: `${binDir}${path.delimiter}${process.env.PATH ?? ""}` },
        readArgs: () => JSON.parse(fs.readFileSync(argsFile, "utf8")),
        cleanup: () => fs.rmSync(binDir, { recursive: true, force: true })
    };
}
