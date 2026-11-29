import Immutable from "immutable";
import command from "../../../utils/command";
import { runEbookConvert } from "../onFinish";

vi.mock("../getConvertOptions", () => ({
    default: () => Promise.resolve({})
}));

const createOutput = () => {
    const logger = { debug: vi.fn() };
    return {
        logger,
        getLogger: () => logger,
        getOptions: () => Immutable.Map({ format: "pdf" }),
        getRoot: () => "/book/_book"
    };
};

describe("runEbookConvert", () => {
    afterEach(() => {
        vi.restoreAllMocks();
    });

    it("runs ebook-convert, writes its output to the debug log and returns the output", async () => {
        const exec = vi.spyOn(command, "exec").mockImplementation((_cmd, options) => {
            options?.onData?.("converting");
            return Promise.resolve() as ReturnType<typeof command.exec>;
        });
        const output = createOutput();
        await expect(runEbookConvert(output)).resolves.toBe(output);
        expect(exec.mock.calls[0][0]).toMatch(/^ebook-convert /);
        expect(output.logger.debug).toHaveBeenCalledWith("converting");
    });

    it("when ebook-convert is not installed (exit code 127), it rejects with RequireInstallError", async () => {
        vi.spyOn(command, "exec").mockImplementation(
            () => Promise.reject(Object.assign(new Error(""), { code: 127 })) as ReturnType<typeof command.exec>
        );
        await expect(runEbookConvert(createOutput())).rejects.toMatchObject({
            type: "install.required",
            message: expect.stringContaining('"ebook-convert" is not installed.')
        });
    });

    it("when ebook-convert fails, it rejects with EbookError", async () => {
        vi.spyOn(command, "exec").mockImplementation(
            () => Promise.reject(Object.assign(new Error("conversion failed"), { code: 1 })) as ReturnType<typeof command.exec>
        );
        await expect(runEbookConvert(createOutput())).rejects.toMatchObject({
            message: expect.stringContaining("conversion failed")
        });
    });
});
