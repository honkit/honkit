import command from "../command";

describe("command.exec", () => {
    it("calls onData with the output of the command and resolves when it exits", async () => {
        const chunks: string[] = [];
        await command.exec(`"${process.execPath}" -e "process.stdout.write('out'); process.stderr.write('err')"`, {
            onData: (data) => chunks.push(data.toString())
        });
        expect(chunks.join("")).toContain("out");
        expect(chunks.join("")).toContain("err");
    });

    it("rejects with the output of the command as the message when it fails", async () => {
        await expect(
            command.exec(`"${process.execPath}" -e "process.stderr.write('failed'); process.exit(2)"`)
        ).rejects.toMatchObject({ code: 2, message: "failed" });
    });
});
