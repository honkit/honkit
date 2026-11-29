import parseStructureFile from "./parseStructureFile";
import Languages from "../models/languages";
import location from "../utils/location";
import { decodePathname } from "../utils/decodePathname";

/**
 Parse languages list from book

 @param {Book} book
 @return {Promise<Book>}
 */

/**
 * The link of a language is a URL, and the folder of "日本語" can be written as "%E6%97%A5%E6%9C%AC%E8%AA%9E/".
 * The folder as written is used when it exists, and the decoded one otherwise.
 */
function getLanguageFolder(book, ref: string): Promise<string> {
    const decoded = decodePathname(ref);
    if (decoded === ref || location.isExternal(ref)) {
        return Promise.resolve(ref);
    }
    return book
        .getFS()
        .exists(ref)
        .then((existsAsWritten: boolean) => (existsAsWritten ? ref : decoded));
}

function parseLanguages(book) {
    const logger = book.getLogger();

    return parseStructureFile(book, "langs").then(([file, result]) => {
        if (!file) {
            return book;
        }

        // An entry that is not a link has no folder. The build warns when the link has a space in its address.
        const items = result.filter((item) => item.ref);
        return Promise.all(items.map((item) => getLanguageFolder(book, item.ref))).then((folders) => {
            const langs = items.map((item, index) => ({ ...item, ref: folders[index] }));
            const languages = Languages.createFromList(file, langs);

            logger.debug.ln("languages index file found at", file.getPath());
            logger.info.ln("parsing multilingual book, with", languages.getList().size, "languages");

            return book.set("languages", languages);
        });
    });
}

export default parseLanguages;
