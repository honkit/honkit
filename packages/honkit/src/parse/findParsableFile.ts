import path from "path";
import parsers from "../parsers";
import { findMapSeries } from "../utils/async";

/**
 Find a file parsable (Markdown or AsciiDoc) in a book

 @param {Book} book
 @param {string} filename
 @return {Promise<File | Undefined>}
 */

function findParsableFile(book, filename) {
    const fs = book.getContentFS();
    const ext = path.extname(filename);
    const basename = path.basename(filename, ext);
    const basedir = path.dirname(filename);

    // Ordered list of extensions to test
    const exts = parsers.extensions;

    return findMapSeries(exts, (ext) => {
        const filepath = basename + ext;

        return fs.findFile(basedir, filepath).then((found) => {
            if (!found || book.isContentFileIgnored(found)) {
                return undefined;
            }

            return fs.statFile(found);
        });
    });
}

export default findParsableFile;
