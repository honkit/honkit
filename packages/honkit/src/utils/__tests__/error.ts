import error from "../error";

// These values match the "error" package (error/typed, error/wrapped) that HonKit used before
describe("error", () => {
    test("typed error formats the message and keeps the options as properties", () => {
        const err = error.FileOutOfScopeError({ filename: "a.md", root: "/book" });

        expect(err).toBeInstanceOf(Error);
        expect(err.message).toBe('"a.md" not in "/book"');
        expect(err.name).toBe("FileOutOfScopeError");
        expect(err.type).toBe("file.out-of-scope");
        expect(err.fullType).toBe("file.out-of-scope");
        expect(err.code).toBe("EACCESS");
        expect(err.filename).toBe("a.md");
        expect(Object.keys(err)[0]).toBe("type");
    });

    test("typed error works with new and replaces missing values with an empty string", () => {
        const err = new error.RequireInstallError({ cmd: "ebook-convert" });

        expect(err.message).toBe('"ebook-convert" is not installed.\n');
        expect(err.code).toBe("ENOENT");
    });

    test("typed error accepts a custom message, and {{key}} keeps {key}", () => {
        const err = error.FileNotParsableError({ filename: "SUMMARY.md", message: "{filename} {{filename}}" });

        expect(err.message).toBe("SUMMARY.md {filename}");
    });

    test("wrapped error includes the message of the cause and keeps the cause", () => {
        const cause = new Error("Not found");
        const err = error.TemplateError(cause, { filename: "page.html" });

        expect(err.message).toBe('Error compiling template "page.html": Not found');
        expect(err.name).toBe("TemplateError");
        expect(err.type).toBe("template");
        expect(err.fullType).toBe("template~!~error.wrapped-unknown");
        expect(err.origMessage).toBe("Not found");
        expect(err.cause).toBe(cause);
        expect(Object.keys(err)).not.toContain("cause");
    });

    test("wrapped error copies code, errno and syscall of a Node.js error", () => {
        const cause = Object.assign(new Error("ENOENT: no such file"), { code: "ENOENT", errno: -2, syscall: "open" });
        const err = new error.PluginError(cause, { plugin: "search" });

        expect(err.message).toBe('Error with plugin "search": ENOENT: no such file');
        expect(err.code).toBe("ENOENT");
        expect(err.errno).toBe(-2);
        expect(err.syscall).toBe("open");
        expect(err.fullType).toBe("plugin~!~error.wrapped-io.open.-2");
    });

    test("wrapped error uses the type of a typed cause in fullType", () => {
        const err = error.ParsingError(error.FileNotFoundError({ filename: "README" }));

        expect(err.message).toBe('Parsing Error: No "README" file (or is ignored)');
        expect(err.fullType).toBe("parse~!~file.not-found");
    });

    test("wrapped error throws when the cause is not an error", () => {
        expect(() => error.ConfigurationError("bad config")).toThrow("first argument must be an error");
    });

    test("enforce converts a string to an Error and removes the Error: prefix", () => {
        const err = error.enforce("Error: something failed");

        expect(err).toBeInstanceOf(Error);
        expect(err.message).toBe("something failed");
    });
});
