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
import { listChangedHeadingIds } from "../utils/headingId";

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

// "https://example.com/page#id" or "//example.com/page#id": not a file of the book
const EXTERNAL_ADDRESS = /^(?:[a-z][a-z0-9+.-]*:|\/\/)/i;

/**
 * For each file of the book, the ids of its headings that changed: from the old id to the new id.
 * The headings are read from the source of the file as it is, without the templating.
 */
function createHeadingIdResolver(contentRoot: string) {
    const changedIdsOfFiles = new Map<string, Promise<Map<string, string>>>();
    const readChangedIds = async (filePath: string): Promise<Map<string, string>> => {
        const parser = parsers.getForFile(filePath);
        const absolutePath = path.resolve(contentRoot, filePath);
        if (!parser || !isInside(absolutePath, contentRoot) || !fs.existsSync(absolutePath)) {
            return new Map();
        }
        if (!fs.statSync(absolutePath).isFile()) {
            return new Map();
        }
        const page = await parser.parsePage(fs.readFileSync(absolutePath, "utf8"), {
            baseDirectory: path.dirname(absolutePath)
        });
        return listChangedHeadingIds(page.content);
    };
    return {
        /**
         * The files that the links of a file can point to, with the ids that changed
         */
        async forFile(filePath: string, source: string) {
            const targets = new Map<string, Map<string, string>>();
            // "#id" is a heading of the file itself
            const addresses = new Set([""]);
            for (const match of source.matchAll(/([^\s()<>"'#]*)#[^\s()<>"'#]+/g)) {
                addresses.add(match[1]);
            }
            for (const address of addresses) {
                let decoded = address;
                try {
                    decoded = decodeURIComponent(address);
                } catch {
                    // not an encoded address: it is used as it is
                }
                if (EXTERNAL_ADDRESS.test(decoded)) {
                    continue;
                }
                const targetPath =
                    decoded === "" ? filePath : LocationUtils.toAbsolute(decoded, path.dirname(filePath), "");
                if (!changedIdsOfFiles.has(targetPath)) {
                    changedIdsOfFiles.set(targetPath, readChangedIds(targetPath));
                }
                targets.set(decoded, await changedIdsOfFiles.get(targetPath));
            }
            return (address: string, id: string) => targets.get(address)?.get(id);
        },
        /** A changed file can have other headings */
        forget(filePath: string) {
            changedIdsOfFiles.delete(filePath);
        }
    };
}

async function migrateBook(book, changesHeadingIds: boolean): Promise<number> {
    const logger = book.getLogger();
    const contentRoot = book.getContentFS().getRoot();
    let count = 0;
    // The files of the book, and then the files that they include
    const filePaths: string[] = (await listMarkdownFiles(book)).map((file) => file.getPath());
    const known = new Set(filePaths);
    const bookFileCount = filePaths.length;
    const headingIds = createHeadingIdResolver(contentRoot);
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
        const issues = findMarkdownMigrationIssues(source, {
            resolveHeadingId: changesHeadingIds ? await headingIds.forFile(filePath, source) : undefined
        });
        if (issues.length === 0) {
            continue;
        }
        count += issues.length;
        for (const issue of issues) {
            logger.info.ln(formatMarkdownMigrationIssue(displayPath, issue));
        }
        fs.writeFileSync(absolutePath, applyMarkdownMigration(source, issues));
        headingIds.forget(filePath);
    }
    return count;
}

/**
 * Change the Markdown files that the book has now, and return the number of changed places
 */
async function migrateOnce(args, kwargs, changesHeadingIds: boolean): Promise<number> {
    const resultBook = await Parse.parseBook(getBook(args, kwargs));
    let count = await migrateBook(resultBook, changesHeadingIds);
    if (resultBook.isMultilingual()) {
        // LANGS.md is in the parent book, and each language is a book
        for (const languageBook of resultBook.getBooks().valueSeq().toArray()) {
            count += await migrateBook(languageBook, changesHeadingIds);
        }
    }
    return count;
}

// LANGS.md, then SUMMARY.md, then the pages, and one more that finds nothing.
// Then the ids of headings in links, and one more that finds nothing.
const MAX_PASSES = 6;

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
            // The ids of headings in links are changed after all other changes: a change such as "##Title" to "## Title"
            // makes a new heading, and a new heading can change the number at the end of the id of another heading.
            let changesHeadingIds = false;
            for (let pass = 0; pass < MAX_PASSES; pass++) {
                const changed = await migrateOnce(args, kwargs, changesHeadingIds);
                count += changed;
                if (changed === 0) {
                    if (changesHeadingIds) {
                        break;
                    }
                    changesHeadingIds = true;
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
