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

/**
 * Change the Markdown files that the book has now, and return the number of changed places
 */
async function migrateOnce(args, kwargs): Promise<number> {
    const resultBook = await Parse.parseBook(getBook(args, kwargs));
    let count = await migrateBook(resultBook);
    if (resultBook.isMultilingual()) {
        // LANGS.md is in the parent book, and each language is a book
        for (const languageBook of resultBook.getBooks().valueSeq().toArray()) {
            count += await migrateBook(languageBook);
        }
    }
    return count;
}

// LANGS.md, then SUMMARY.md, then the pages, and one more that finds nothing
const MAX_PASSES = 4;

export default {
    name: "migrate [book]",
    description: "rewrite Markdown that HonKit 7 read differently from CommonMark, and list the changes",
    options: [options.log],
    exec: async function (args, kwargs) {
        const logger = getBook(args, kwargs).getLogger();

        setMarkdownMigrationReport(false);
        let count = 0;
        try {
            // A page that SUMMARY.md links with a space in the path is not in the book until the link is changed,
            // and the same goes for a language in LANGS.md. So the book is read again after each change.
            for (let pass = 0; pass < MAX_PASSES; pass++) {
                const changed = await migrateOnce(args, kwargs);
                count += changed;
                if (changed === 0) {
                    break;
                }
            }
        } finally {
            setMarkdownMigrationReport(true);
        }

        if (count === 0) {
            logger.info.ok("No Markdown needs a change.");
            return;
        }
        const places = count === 1 ? "1 place" : `${count} places`;
        logger.info.ok(`${places} changed.`);
        logger.info.ln(`See ${MIGRATION_GUIDE_URL}`);
    }
};
