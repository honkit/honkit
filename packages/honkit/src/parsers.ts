import path from "path";
import Immutable from "immutable";
import markdownParser from "@honkit/markdown";
import asciidocParser from "@honkit/asciidoc";
import EXTENSIONS_MARKDOWN from "./constants/extsMarkdown";
import EXTENSIONS_ASCIIDOC from "./constants/extsAsciidoc";
import Parser from "./models/parser";

const createParsers = (markdown) =>
    // This list is ordered by priority of parsers to use
    Immutable.List([
        Parser.create("markdown", EXTENSIONS_MARKDOWN, markdown),

        Parser.create("asciidoc", EXTENSIONS_ASCIIDOC, asciidocParser)
    ]);

let parsers = createParsers(markdownParser);

/**
 * Change the implementation that converts Markdown files.
 * Without an argument, the default one (@honkit/markdown) is used again.
 * A book chooses it with "markdown.parser" in book.json, see parse/useMarkdownParser.
 */
function setMarkdownParser(markdown = markdownParser) {
    parsers = createParsers(markdown);
}

/**
 * Return a specific parser by its name
 *
 * @param {string} name
 * @return {Parsers|undefined}
 */
function getParser(name) {
    return parsers.find((parser) => {
        return parser.getName() === name;
    });
}

/**
 * Return a specific parser according to an extension
 *
 * @param {string} ext
 * @return {Parsers|undefined}
 */
function getParserByExt(ext) {
    return parsers.find((parser) => {
        return parser.matchExtension(ext);
    });
}

/**
 * Return parser for a file
 *
 * @param {string} ext
 * @return {Parsers|undefined}
 */
function getParserForFile(filename) {
    return getParserByExt(path.extname(filename));
}

// List all parsable extensions
const extensions = createParsers(markdownParser)
    .map((parser) => {
        return parser.getExtensions();
    })
    .flatten();

export default {
    extensions: extensions,
    get: getParser,
    setMarkdownParser: setMarkdownParser,
    getByExt: getParserByExt,
    getForFile: getParserForFile
};
