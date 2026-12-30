import path from "path";
import WebsiteGenerator from "../website";
import JSONUtils from "../../json";
import Templating from "../../templating";
import error from "../../utils/error";
import command from "../../utils/command";
import fileToOutput from "../helper/fileToOutput";
import writeFile from "../helper/writeFile";
import getConvertOptions from "./getConvertOptions";

const SUMMARY_FILE = "SUMMARY.html";

/**
 Write the SUMMARY.html

 @param {Output}
 @return {Output}
 */
function writeSummary(output) {
    const options = output.getOptions();
    const prefix = options.get("prefix");

    const filePath = SUMMARY_FILE;
    const engine = WebsiteGenerator.createTemplateEngine(output, filePath);
    const context = JSONUtils.encodeOutput(output);

    // Render the theme
    return (
        Templating.renderFile(engine, `${prefix}/summary.html`, context)

            // Write it to the disk
            .then((tplOut) => {
                return writeFile(output, filePath, tplOut.getContent());
            })
    );
}

/**
 Return the HTML input file to pass to ebook-convert.
 For single-document books without SUMMARY.md or GLOSSARY.md, pass the document
 directly so Calibre does not prepend a single-entry Table of Contents page.

 @param {Output} output
 @return {string}
 */
function getEbookInputFile(output) {
    const book = output.getBook();
    const summary = book.getSummary();
    if (summary.getFile().exists()) {
        return SUMMARY_FILE;
    }

    const glossary = book.getGlossary();
    if (glossary.getFile().exists()) {
        return SUMMARY_FILE;
    }

    const articles = summary.getArticlesAsList();
    if (articles.size !== 1) {
        return SUMMARY_FILE;
    }

    const articlePath = articles.get(0).getPath();
    if (!articlePath) {
        return SUMMARY_FILE;
    }

    return fileToOutput(output, articlePath);
}

/**
 Generate the ebook file as "index.pdf"

 @param {Output}
 @return {Output}
 */
function runEbookConvert(output) {
    const logger = output.getLogger();
    const options = output.getOptions();
    const format = options.get("format");
    const outputFolder = output.getRoot();

    if (!format) {
        return Promise.resolve(output);
    }

    return getConvertOptions(output)
        .then((options) => {
            const inputFile = getEbookInputFile(output);
            // The document is the input itself: do not follow its links, or a linked HTML file becomes a part of the book
            const convertOptions = inputFile === SUMMARY_FILE ? options : { ...options, "--max-levels": "0" };
            const args = [
                path.resolve(outputFolder, inputFile),
                path.resolve(outputFolder, `index.${format}`),
                ...command.optionsToArgs(convertOptions)
            ];

            return command
                .execFile("ebook-convert", args, {
                    // Write the output of ebook-convert to the debug log
                    onData: (data) => {
                        logger.debug(data);
                    }
                })
                .catch((err) => {
                    // ENOENT: the command is not found. 127: the same, from a shell
                    if (err.code === "ENOENT" || err.code == 127) {
                        throw error.RequireInstallError({
                            cmd: "ebook-convert",
                            install: "Install it from Calibre: https://calibre-ebook.com"
                        });
                    }

                    throw error.EbookError(err);
                });
        })
        .then(() => output);
}

/**
 Finish the generation, generates the SUMMARY.html

 @param {Output}
 @return {Output}
 */
function onFinish(output) {
    return writeSummary(output).then(runEbookConvert);
}

export { runEbookConvert };
export default onFinish;
