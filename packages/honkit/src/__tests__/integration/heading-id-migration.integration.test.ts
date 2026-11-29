import fs from "fs";
import path from "path";
import { runCommandInFixtureCopy } from "./__helpers__/cli";

/**
 * The id of a heading is made as GitHub makes it since HonKit 8.0.1.
 * `honkit migrate` changes the links of the book that have an old id.
 */
describe("heading id migration", () => {
    const timeout = 60 * 1000;

    it(
        "when `honkit migrate` runs, the links with an old id get the new id of the heading",
        async () => {
            const result = await runCommandInFixtureCopy("migrate", "heading-id-migration");
            try {
                expect(result.exitCode).toBe(0);
                const read = (fileName: string) => fs.readFileSync(path.join(result.outputDir, fileName), "utf8");
                expect(read("SUMMARY.md")).toMatchSnapshot("SUMMARY.md");
                expect(read("README.md")).toMatchSnapshot("README.md");
                expect(read("guide/views.md")).toMatchSnapshot("guide/views.md");

                // The command reads the book again until it finds nothing, so a new id is not read as an old id.
                expect(`${result.stdout}\n${result.stderr}`).toContain(">> 9 places changed.");
            } finally {
                result.cleanup();
            }
        },
        timeout
    );
});
