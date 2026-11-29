import error from "../utils/error";
import lookupStructureFile from "./lookupStructureFile";
import path from "path";
import { reportMarkdownMigration } from "./reportMarkdownMigration";

/**
 Parse a ParsableFile using a specific method

 @param {Book} book
 @param {FS} fs
 @param {ParsableFile} file
 @param {string} type
 @return {Promise<Array<String, List|Map>>}
 */
function parseFile(book, fs, file, type) {
    const filepath = file.getPath();
    const parser = file.getParser();

    if (!parser) {
        return Promise.reject(
            error.FileNotParsableError({
                filename: filepath
            })
        );
    }

    const baseDirectory = path.dirname(filepath);
    return fs
        .readAsString(filepath)
        .then((content) => {
            // The readme is also a page, and it is reported as a page.
            if (type !== "readme") {
                reportMarkdownMigration(book, file, content);
            }
            if (type === "readme") {
                return parser.parseReadme(content, { baseDirectory });
            } else if (type === "glossary") {
                return parser.parseGlossary(content, { baseDirectory });
            } else if (type === "summary") {
                return parser.parseSummary(content, { baseDirectory });
            } else if (type === "langs") {
                return parser.parseLanguages(content, { baseDirectory });
            } else {
                throw new Error(`Parsing invalid type "${type}"`);
            }
        })
        .then((result) => {
            return [file, result];
        });
}

/**
 Parse a structure file (ex: SUMMARY.md, GLOSSARY.md).
 It uses the configuration to find the specified file.

 @param {Book} book
 @param {string} type: one of ["glossary", "readme", "summary"]
 @return {Promise<List|Map>}
 */

function parseStructureFile(book, type) {
    const fs = book.getContentFS();

    return lookupStructureFile(book, type).then((file) => {
        if (!file) return [undefined, undefined];

        return parseFile(book, fs, file, type);
    });
}

export default parseStructureFile;
