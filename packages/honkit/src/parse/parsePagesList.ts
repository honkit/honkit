import path from "path";
import Immutable from "immutable";
import timing from "../utils/timing";
import Page from "../models/page";
import walkSummary from "./walkSummary";
import parsePage from "./parsePage";

/**
 Parse a page from a path

 @param {Book} book
 @param {string} filePath
 @return {Page?}
 */
function parseFilePage(book, filePath) {
    const fs = book.getContentFS();

    return fs
        .statFile(filePath)
        .then(
            (file) => {
                // A file without a parser, like a PDF, is not a page.
                // It is copied as an asset instead.
                // https://github.com/honkit/honkit/issues/453
                if (!file.getParser()) {
                    return null;
                }
                const page = Page.createForFile(file);
                return parsePage(book, page);
            },
            (err) => {
                // file doesn't exist
                return null;
            }
        )
        .catch((err) => {
            const logger = book.getLogger();
            logger.error.ln(`error while parsing page "${filePath}":`);
            throw err;
        });
}

/**
 * Return true when the output of the page is in the output directory of the whole book.
 * "../notes.md" is not: the page would be written over a file that is next to the output directory.
 * A book of a language is written in the folder of the language, so it can use a page of the main book.
 */
function isInOutput(book, filePath: string): boolean {
    const outputPath = path.join(book.getLanguage() || "", filePath);
    return outputPath !== ".." && !outputPath.startsWith(`..${path.sep}`);
}

/**
 Parse all pages from a book as an OrderedMap

 @param {Book} book
 @return {Promise<OrderedMap<Page>>}
 */
function parsePagesList(book) {
    const summary = book.getSummary();
    const glossary = book.getGlossary();
    let map = Immutable.OrderedMap();

    // Parse pages from summary
    return (
        timing
            .measure(
                "parse.listPages",
                walkSummary(summary, (article) => {
                    if (!article.isPage()) return;

                    const filepath = article.getPath();

                    if (!isInOutput(book, filepath)) return;

                    // Is the page ignored?
                    if (book.isContentFileIgnored(filepath)) return;

                    return parseFilePage(book, filepath).then((page) => {
                        // file doesn't exist
                        if (!page) {
                            return;
                        }

                        map = map.set(filepath, page);
                    });
                })
            )

            // Parse glossary
            .then(() => {
                const file = glossary.getFile();

                if (!file.exists()) {
                    return;
                }

                return parseFilePage(book, file.getPath()).then((page) => {
                    // file doesn't exist
                    if (!page) {
                        return;
                    }

                    map = map.set(file.getPath(), page);
                });
            })

            .then(() => {
                return map;
            })
    );
}

export default parsePagesList;
