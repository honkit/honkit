import fs from "fs";
import path from "path";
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

function isInside(filePath: string, rootPath: string): boolean {
    const relative = path.relative(rootPath, filePath);
    return relative !== "" && relative !== ".." && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative);
}

async function migrateBook(book): Promise<number> {
    const logger = book.getLogger();
    const contentFS = book.getContentFS();
    let count = 0;
    for (const file of await listMarkdownFiles(book)) {
        const absolutePath = contentFS.resolve(file.getPath());
        // A link in the book folder can point to a file outside of the book. The command changes only files of the book.
        if (!isInside(fs.realpathSync(absolutePath), fs.realpathSync(contentFS.getRoot()))) {
            logger.warn.ln(`${getDisplayPath(book, file)} is skipped: the file is outside of the book`);
            continue;
        }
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
        fs.writeFileSync(absolutePath, applyMarkdownMigration(source, issues));
    }
    return count;
}

export default {
    name: "migrate [book]",
    description: "rewrite Markdown that HonKit 8 reads differently, and list the changes",
    options: [options.log],
    exec: async function (args, kwargs) {
        const book = getBook(args, kwargs);
        const logger = book.getLogger();

        setMarkdownMigrationReport(false);
        let count = 0;
        try {
            const resultBook = await Parse.parseBook(book);
            if (resultBook.isMultilingual()) {
                // LANGS.md is in the parent book, and each language is a book
                count += await migrateBook(resultBook);
                for (const languageBook of resultBook.getBooks().valueSeq().toArray()) {
                    count += await migrateBook(languageBook);
                }
            } else {
                count += await migrateBook(resultBook);
            }
        } finally {
            setMarkdownMigrationReport(true);
        }

        if (count === 0) {
            logger.info.ok("No Markdown needs a change for HonKit 8.");
            return;
        }
        const places = count === 1 ? "1 place" : `${count} places`;
        logger.info.ok(`${places} changed. The output of this version of HonKit stays the same.`);
        logger.info.ln(`See ${MIGRATION_GUIDE_URL}`);
    }
};
