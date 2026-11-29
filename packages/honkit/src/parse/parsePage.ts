import parsePageFromString from "./parsePageFromString";
import { reportMarkdownMigration } from "./reportMarkdownMigration";

/**
 * Parse a page, read its content and parse the YAMl header
 *
 * @param {Book} book
 * @param {Page} page
 * @return {Promise<Page>}
 */

function parsePage(book, page) {
    const fs = book.getContentFS();
    const file = page.getFile();

    return fs.readAsString(file.getPath()).then((content) => {
        reportMarkdownMigration(book, file, content);
        return parsePageFromString(page, content);
    });
}

export default parsePage;
