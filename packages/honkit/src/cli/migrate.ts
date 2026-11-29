import fs from "fs";
import Immutable from "immutable";
import options from "./options";
import getBook from "./getBook";
import Parse from "../parse";
import {
    applyMarkdownMigration,
    findMarkdownMigrationIssues,
    formatMarkdownMigrationIssue
} from "../utils/markdownMigration";
import { getDisplayPath, MIGRATION_GUIDE_URL, setMarkdownMigrationReport } from "../parse/reportMarkdownMigration";

const fixOption = {
    name: "fix",
    description: "Rewrite the Markdown files. Without it, the places are only listed",
    defaults: false
};

/**
 * The Markdown files of a book: SUMMARY, GLOSSARY, LANGS and the pages of the summary (the readme is a page)
 */
async function listMarkdownFiles(book) {
    const files = [book.getSummary().getFile(), book.getGlossary().getFile(), book.getLanguages().getFile()];
    const pages = await Parse.parsePagesList(book);
    pages.forEach((page) => {
        files.push(page.getFile());
    });
    return Immutable.OrderedMap(
        files
            .filter((file) => file.exists() && file.getParser() && file.getParser().getName() === "markdown")
            .map((file) => [file.getPath(), file] as [string, typeof file])
    )
        .valueSeq()
        .toArray();
}

async function migrateBook(book, shouldFix: boolean): Promise<number> {
    const logger = book.getLogger();
    const contentFS = book.getContentFS();
    let count = 0;
    for (const file of await listMarkdownFiles(book)) {
        const absolutePath = contentFS.resolve(file.getPath());
        const source = fs.readFileSync(absolutePath, "utf8");
        const issues = findMarkdownMigrationIssues(source);
        if (issues.length === 0) {
            continue;
        }
        count += issues.length;
        const displayPath = getDisplayPath(book, file);
        for (const issue of issues) {
            logger.info.ln(formatMarkdownMigrationIssue(displayPath, issue));
        }
        if (shouldFix) {
            fs.writeFileSync(absolutePath, applyMarkdownMigration(source, issues));
        }
    }
    return count;
}

export default {
    name: "migrate [book]",
    description: "list Markdown that HonKit 8 reads differently, and rewrite it with --fix",
    options: [options.log, fixOption],
    exec: async function (args, kwargs) {
        const book = getBook(args, kwargs);
        const logger = book.getLogger();
        const shouldFix = Boolean(kwargs.fix);

        setMarkdownMigrationReport(false);
        let count = 0;
        try {
            const resultBook = await Parse.parseBook(book);
            if (resultBook.isMultilingual()) {
                // LANGS.md is in the parent book, and each language is a book
                count += await migrateBook(resultBook, shouldFix);
                for (const languageBook of resultBook.getBooks().valueSeq().toArray()) {
                    count += await migrateBook(languageBook, shouldFix);
                }
            } else {
                count += await migrateBook(resultBook, shouldFix);
            }
        } finally {
            setMarkdownMigrationReport(true);
        }

        if (count === 0) {
            logger.info.ok("No Markdown needs a change for HonKit 8.");
            return;
        }
        const places = count === 1 ? "1 place" : `${count} places`;
        if (shouldFix) {
            logger.info.ok(`${places} changed. The output of this version of HonKit stays the same.`);
        } else {
            logger.info.ln(`${places} to change. Run "honkit migrate --fix" to change them.`);
            logger.info.ln(`See ${MIGRATION_GUIDE_URL}`);
        }
    }
};
