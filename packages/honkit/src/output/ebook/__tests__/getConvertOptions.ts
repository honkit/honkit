import Config from "../../../models/config";
import validateConfig from "../../../parse/validateConfig";
import { applyUserOptions } from "../getConvertOptions";

const defaults = {
    "--max-levels": "1",
    "--breadth-first": true,
    "--pdf-page-numbers": true,
    "--title": "My book"
};

const configWith = (bookJson) => Config.createWithValues(validateConfig(bookJson));

describe("applyUserOptions", () => {
    it("keeps the options of HonKit when ebookConvert is not set", () => {
        expect(applyUserOptions(defaults, configWith({}), "pdf")).toEqual(defaults);
    });

    it("adds and overrides options with ebookConvert.options for every format", () => {
        const config = configWith({
            ebookConvert: { options: { "--max-levels": 2, "--pdf-hyphenate": true } }
        });
        for (const format of ["pdf", "epub", "mobi"]) {
            expect(applyUserOptions(defaults, config, format)).toEqual({
                ...defaults,
                "--max-levels": 2,
                "--pdf-hyphenate": true
            });
        }
    });

    it("uses the options of the format over ebookConvert.options, and only for that format", () => {
        const config = configWith({
            ebookConvert: {
                options: { "--max-levels": 2 },
                pdf: { "--max-levels": 3 },
                epub: { "--epub-version": "3" }
            }
        });
        expect(applyUserOptions(defaults, config, "pdf")["--max-levels"]).toBe(3);
        expect(applyUserOptions(defaults, config, "pdf")["--epub-version"]).toBeUndefined();
        expect(applyUserOptions(defaults, config, "epub")).toMatchObject({
            "--max-levels": 2,
            "--epub-version": "3"
        });
    });

    it("removes an option of HonKit with false or null", () => {
        const config = configWith({
            ebookConvert: { options: { "--breadth-first": false, "--pdf-page-numbers": null } }
        });
        const options = applyUserOptions(defaults, config, "pdf");
        expect(options["--breadth-first"]).toBe(false);
        expect(options["--pdf-page-numbers"]).toBeNull();
    });
});

describe("ebookConvert in book.json", () => {
    it("rejects an option name that does not start with --", () => {
        expect(() => validateConfig({ ebookConvert: { options: { "max-levels": 2 } } })).toThrow();
    });

    it("rejects a value that is not a string, number, boolean or null", () => {
        expect(() => validateConfig({ ebookConvert: { pdf: { "--max-levels": [2] } } })).toThrow();
    });

    it("rejects an unknown format", () => {
        expect(() => validateConfig({ ebookConvert: { docx: { "--max-levels": 2 } } })).toThrow();
    });
});
