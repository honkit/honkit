import command from "../command";

describe("command.execFile", () => {
    it("passes each argument as it is, without a shell", async () => {
        const chunks: string[] = [];
        const value = `a "quoted" value with spaces; echo injected $HOME`;
        await command.execFile(process.execPath, ["-e", "process.stdout.write(process.argv[1])", value], {
            onData: (data) => chunks.push(data.toString())
        });
        expect(chunks.join("")).toBe(value);
    });

    it("calls onData with stdout and stderr", async () => {
        const chunks: string[] = [];
        await command.execFile(process.execPath, ["-e", "process.stdout.write('out'); process.stderr.write('err')"], {
            onData: (data) => chunks.push(data.toString())
        });
        expect(chunks.join("")).toContain("out");
        expect(chunks.join("")).toContain("err");
    });

    it("rejects with the output of the command as the message when it fails", async () => {
        await expect(
            command.execFile(process.execPath, ["-e", "process.stderr.write('failed'); process.exit(2)"])
        ).rejects.toMatchObject({ code: 2, message: "failed" });
    });

    it("rejects with code ENOENT when the command is not installed", async () => {
        await expect(command.execFile("honkit-command-that-does-not-exist", [])).rejects.toMatchObject({
            code: "ENOENT"
        });
    });
});

describe("command.optionsToArgs", () => {
    it("turns options into arguments: true has no value, and null, undefined and false are left out", () => {
        expect(
            command.optionsToArgs({
                "--title": 'My "book"',
                "--margin-top": 36,
                "--no-default-epub-cover": true,
                "--cover": undefined,
                "--chapter": null,
                "--disabled": false
            })
        ).toEqual(['--title=My "book"', "--margin-top=36", "--no-default-epub-cover"]);
    });
});
