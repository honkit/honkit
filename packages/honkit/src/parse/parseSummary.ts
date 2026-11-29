import parseStructureFile from "./parseStructureFile";
import Summary from "../models/summary";
import modifiers from "../modifiers";
import decodeSummaryRefs from "./decodeSummaryRefs";
const SummaryModifier = modifiers.Summary;

/**
 Parse summary in a book, the summary can only be parsed
 if the readme as be detected before.

 @param {Book} book
 @return {Promise<Book>}
 */

function parseSummary(book) {
    const readme = book.getReadme();
    const logger = book.getLogger();
    const readmeFile = readme.getFile();

    return parseStructureFile(book, "summary")
        .then(([file, result]) => {
            if (!file) {
                return [file, []];
            }
            return decodeSummaryRefs(book, result.parts).then((parts) => [file, parts]);
        })
        .then(([file, parts]) => {
            let summary;

            if (!file) {
                logger.warn.ln("no summary file in this book");
                summary = new Summary();
            } else {
                logger.debug.ln("summary file found at", file.getPath());
                summary = Summary.createFromParts(file, parts);
            }

            // Insert readme as first entry if not in SUMMARY.md
            const readmeArticle = summary.getByPath(readmeFile.getPath());

            if (readmeFile.exists() && !readmeArticle) {
                summary = SummaryModifier.unshiftArticle(summary, {
                    title: "Introduction",
                    ref: readmeFile.getPath()
                });
            }

            // Set new summary
            return book.setSummary(summary);
        });
}

export default parseSummary;
