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
import { MIGRATION_GUIDE_URL, setMarkdownMigrationReport } from "../parse/reportMarkdownMigration";
import LocationUtils from "../utils/location";
import parsers from "../parsers";

/**
 * The Markdown files of a book: SUMMARY, GLOSSARY, LANGS and the pages of the summary (the readme is a page).
 * The files that these files include are added when they are read.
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

// "{% include "./part.md" %}": the file is read with the page that includes it, and is not a page of the summary
const INCLUDE_TAG = /\{%-?\s*(?:include|extends|import|from)\s+(["'])([^"'\r\n]+)\1/g;

// A tag in a raw block or in a template comment is an example: the build does not read its file.
const NOT_TEMPLATE = /\{%-?\s*raw\s*-?%\}[^]*?\{%-?\s*endraw\s*-?%\}|\{#[^]*?#\}/g;

/**
 * The Markdown files that a file includes, as paths in the book. A file from git or a file that does not exist is left out.
 * `template` is the source as the build gives it to the template engine.
 */
function listIncludedFiles(contentRoot: string, filePath: string, template: string): string[] {
    return [...template.replace(NOT_TEMPLATE, "").matchAll(INCLUDE_TAG)]
        .map((match) => LocationUtils.toAbsolute(match[2], path.dirname(filePath), ""))
        .filter((includedPath) => {
            const parser = parsers.getForFile(includedPath);
            const absolutePath = path.resolve(contentRoot, includedPath);
            return (
                Boolean(parser) &&
                parser.getName() === "markdown" &&
                isInside(absolutePath, contentRoot) &&
                fs.existsSync(absolutePath) &&
                fs.statSync(absolutePath).isFile()
            );
        });
}

async function migrateBook(book): Promise<number> {
    const logger = book.getLogger();
    const contentRoot = book.getContentFS().getRoot();
    let count = 0;
    // The files of the book, and then the files that they include
    const filePaths: string[] = (await listMarkdownFiles(book)).map((file) => file.getPath());
    const known = new Set(filePaths);
    const bookFileCount = filePaths.length;
    for (let index = 0; index < filePaths.length; index++) {
        const filePath = filePaths[index];
        const absolutePath = path.resolve(contentRoot, filePath);
        const displayPath = path.relative(process.cwd(), absolutePath) || filePath;
        // A link in the book folder can point to a file outside of the book. The command changes only files of the book.
        if (!isInside(fs.realpathSync(absolutePath), fs.realpathSync(contentRoot))) {
            logger.warn.ln(`${displayPath} is skipped: the file is outside of the book`);
            continue;
        }
        const source = fs.readFileSync(absolutePath, "utf8");
        // The build puts the code of a page in raw blocks before the template is read, so a tag in that code is an example.
        // It does this for code at the top level only: a tag in code of a list or a quote is read.
        // An included file is given to the template engine as it is.
        const template = index < bookFileCount ? await parsers.getForFile(filePath).preparePage(source) : source;
        for (const includedPath of listIncludedFiles(contentRoot, filePath, template)) {
            if (!known.has(includedPath)) {
                known.add(includedPath);
                filePaths.push(includedPath);
            }
        }
        const issues = findMarkdownMigrationIssues(source);
        if (issues.length === 0) {
            continue;
        }
        count += issues.length;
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
