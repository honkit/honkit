import Immutable from "immutable";
import command from "../../../utils/command";
import { runEbookConvert } from "../onFinish";

vi.mock("../getConvertOptions", () => ({
    default: () =>
        Promise.resolve({
            "--title": 'A "quoted" title; echo injected',
            "--no-default-epub-cover": true,
            "--cover": undefined
        })
}));

const createOutput = (root = "/book/_book") => {
    const logger = { debug: vi.fn() };
    return {
        logger,
        getLogger: () => logger,
        getOptions: () => Immutable.Map({ format: "pdf" }),
        getRoot: () => root
    };
};

describe("runEbookConvert", () => {
    afterEach(() => {
        vi.restoreAllMocks();
    });

    it("runs ebook-convert with the arguments as they are, writes its output to the debug log and returns the output", async () => {
        const execFile = vi.spyOn(command, "execFile").mockImplementation((_file, _args, options) => {
            options?.onData?.("converting");
            return Promise.resolve();
        });
        const output = createOutput("/path with space/_book");
        await expect(runEbookConvert(output)).resolves.toBe(output);
        const [file, args] = execFile.mock.calls[0];
        expect(file).toBe("ebook-convert");
        // A path with a space and a value with a quote stay one argument each: no shell interprets them
        expect(args).toEqual([
            expect.stringMatching(/path with space[\\/]_book[\\/]SUMMARY\.html$/),
            expect.stringMatching(/path with space[\\/]_book[\\/]index\.pdf$/),
            '--title=A "quoted" title; echo injected',
            "--no-default-epub-cover"
        ]);
        expect(output.logger.debug).toHaveBeenCalledWith("converting");
    });

    it("when ebook-convert is not installed, it rejects with RequireInstallError", async () => {
        vi.spyOn(command, "execFile").mockImplementation(() =>
            Promise.reject(Object.assign(new Error("spawn ebook-convert ENOENT"), { code: "ENOENT" }))
        );
        await expect(runEbookConvert(createOutput())).rejects.toMatchObject({
            type: "install.required",
            message: expect.stringContaining('"ebook-convert" is not installed.')
        });
    });

    it("when ebook-convert fails, it rejects with EbookError", async () => {
        vi.spyOn(command, "execFile").mockImplementation(() =>
            Promise.reject(Object.assign(new Error("conversion failed"), { code: 1 }))
        );
        await expect(runEbookConvert(createOutput())).rejects.toMatchObject({
            message: expect.stringContaining("conversion failed")
        });
    });
});
