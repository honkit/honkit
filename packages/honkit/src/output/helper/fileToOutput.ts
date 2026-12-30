import crypto from "crypto";
import path from "path";
import PathUtils from "../../utils/path";
import LocationUtils from "../../utils/location";

const OUTPUT_EXTENSION = ".html";

/**
 * File name of a page for the PDF output.
 *
 * calibre 4 and later lose the links to a file whose name has a space. It also makes non-ASCII names ASCII,
 * and this adds spaces: "日本語.html" becomes "Ri Ben Yu.html". So use a hash for a name with other characters.
 * The name does not appear in the PDF. The directory is kept, because relative paths of assets depend on it.
 */
const toPDFSafePath = (filePath: string): string => {
    const basename = path.basename(filePath);
    if (/^[\w.-]+$/.test(basename)) {
        return filePath;
    }
    const hash = crypto.createHash("sha256").update(basename).digest("hex").slice(0, 16);
    return path.join(path.dirname(filePath), `page-${hash}${OUTPUT_EXTENSION}`);
};

/**
 * Convert a filePath (absolute) to a filename for output
 *
 * @param {Output} output
 * @param {string} filePath
 * @return {string}
 */

function fileToOutput(output, filePath) {
    const book = output.getBook();
    const readme = book.getReadme();
    const fileReadme = readme.getFile();
    const isBookReadme = fileReadme.exists() && filePath == fileReadme.getPath();
    // Other README files become the index of their directory too,
    // except where the book readme (structure.readme) already uses that index
    const isDirectoryReadme =
        path.basename(filePath, path.extname(filePath)) == "README" &&
        !(fileReadme.exists() && path.dirname(filePath) == path.dirname(fileReadme.getPath()));

    if (isBookReadme || isDirectoryReadme) {
        filePath = path.join(path.dirname(filePath), `index${OUTPUT_EXTENSION}`);
    } else {
        filePath = PathUtils.setExtension(filePath, OUTPUT_EXTENSION);
        if (output.getOptions().get("format") === "pdf") {
            filePath = toPDFSafePath(filePath);
        }
    }

    return LocationUtils.normalize(filePath);
}

export default fileToOutput;
