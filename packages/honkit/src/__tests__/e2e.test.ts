import { run } from "../bin";
import path from "path";
import { stripVTControlCharacters } from "util";
import type { MockInstance, SnapshotSerializer } from "vitest";

const CWD = process.cwd();
// Print the log without the color codes
const stripAnsi: SnapshotSerializer = {
    test: (value: unknown) => typeof value === "string" && stripVTControlCharacters(value) !== value,
    serialize: (value: string, config, indentation, depth, refs, printer) =>
        printer(stripVTControlCharacters(value), config, indentation, depth, refs)
};
const cwdPlugin: SnapshotSerializer = {
    test: (value: any) => typeof value === "string" && value.includes(CWD),
    print: (value: unknown, serialize: any) => {
        if (typeof value === "string") {
            return serialize(value.split(CWD).join("<CWD>").replace(/\\/g, "/"));
        }
        return value;
    },
};
expect.addSnapshotSerializer(stripAnsi);
expect.addSnapshotSerializer(cwdPlugin);
describe("e2e", function () {
    let stdoutMock: MockInstance<typeof process.stdout.write>;
    beforeEach(() => {
        stdoutMock = vi.spyOn(process.stdout, "write").mockImplementation(() => true);
    });
    afterEach(() => {
        stdoutMock.mockRestore();
    });
    it("`honkit parse` for multilang", async () => {
        await run([process.argv[0], "honkit", "parse", path.join(__dirname, "__fixtures__/multilang")]);
        expect(stdoutMock.mock.calls).toMatchInlineSnapshot(`
            [
              [
                "info: parsing multilingual book, with 2 languages 
            ",
              ],
              [
                "warn: no summary file in this book 
            ",
              ],
              [
                "warn: no summary file in this book 
            ",
              ],
              [
                "info: Book located in: <CWD>/src/__tests__/__fixtures__/multilang 
            ",
              ],
              [
                "info: 2 languages 
            ",
              ],
              [
                "info: Language: English 
            ",
              ],
              [
                "info: Introduction file is README.md 
            ",
              ],
              [
                "info:  
            ",
              ],
              [
                "info: Language: Japanese 
            ",
              ],
              [
                "info: Introduction file is README.md 
            ",
              ],
              [
                "info:  
            ",
              ],
            ]
        `);
    });
});
