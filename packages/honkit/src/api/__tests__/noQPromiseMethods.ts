import fs from "fs";
import path from "path";

/**
 * HonKit uses native promises inside (https://github.com/honkit/honkit/issues/330).
 * The Q-style methods exist only on the promises that HonKit returns to plugins and library users
 * (`api/qCompatiblePromise.ts`). A call of these methods in the source would fail on a native promise,
 * and TypeScript does not catch it where the value is `any`, so this test looks for them in the source.
 */
const srcDir = path.join(__dirname, "../..");

const Q_METHOD_CALL = /\.(fail|fin|thenResolve|spread|tap|nodeify|progress)\(/;

/** Calls that look like a Q-style method but are not one */
const ALLOWED = [
    // Logger: mark the end of an operation as failed
    { file: "utils/logger.ts", line: "that.fail(level);" }
];

function listSourceFiles(dir: string): string[] {
    return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
        const filePath = path.join(dir, entry.name);
        if (entry.isDirectory()) {
            return entry.name === "__tests__" ? [] : listSourceFiles(filePath);
        }
        return entry.name.endsWith('.ts') ? [filePath] : [];
    });
}

describe("the source of HonKit", () => {
    const files = listSourceFiles(srcDir).map((filePath) => ({
        file: path.relative(srcDir, filePath).split(path.sep).join("/"),
        content: fs.readFileSync(filePath, "utf8")
    }));

    it("finds the source files", () => {
        expect(files.map(({ file }) => file)).toContain("api/qCompatiblePromise.ts");
    });

    it("does not call the Q-style promise methods outside of api/qCompatiblePromise.ts", () => {
        const calls = files
            .filter(({ file }) => file !== "api/qCompatiblePromise.ts")
            .flatMap(({ file, content }) =>
                content
                    .split(/\r?\n/)
                    .map((line, index) => ({ file, lineNumber: index + 1, line: line.trim() }))
                    .filter(({ line }) => !line.startsWith("*") && !line.startsWith("//"))
                    .filter(({ line }) => Q_METHOD_CALL.test(line))
                    .filter(({ file, line }) => !ALLOWED.some((allowed) => allowed.file === file && allowed.line === line))
                    .map(({ file, lineNumber, line }) => `${file}:${lineNumber}: ${line}`)
            );
        expect(calls).toEqual([]);
    });

    it("does not import the removed Q shim (utils/promise)", () => {
        const imports = files
            .filter(({ content }) => /from "(\.\.?\/)+(utils\/)?promise"/.test(content))
            .map(({ file }) => file);
        expect(imports).toEqual([]);
    });
});
