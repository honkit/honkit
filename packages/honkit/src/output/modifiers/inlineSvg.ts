import path from "path";
import fs from "../../utils/fs";
import LocationUtils from "../../utils/location";
import editHTMLElement from "./editHTMLElement";
import * as cheerio from "cheerio";
import { decodePathname } from "../../utils/decodePathname";
import { removeSvgScripts } from "../../utils/removeSvgScripts";

/**
 Inline SVG images as needed

 @param {string} rootFolder
 @param {HTMLDom} $
 @return {Promise}
 */

function inlineSvg(rootFolder, currentFile, $) {
    const currentDirectory = path.dirname(currentFile);

    return editHTMLElement($, "img", ($img) => {
        let src = $img.attr("src");
        if (!src || path.extname(src) !== ".svg") {
            return;
        }
        // A remote SVG stays external when fetchRemoteImages could not download it
        if (LocationUtils.isExternal(src) || LocationUtils.isProtocolRelative(src)) {
            return;
        }

        // Calcul absolute path for this
        src = LocationUtils.toAbsolute(src, currentDirectory, ".");
        // The src is a URL: a Markdown image of "my logo.svg" has "my%20logo.svg".
        // The file is read by the name as written when it exists, and by the decoded name otherwise.
        const writtenPath = path.join(rootFolder, src);
        const decodedPath = path.join(rootFolder, decodePathname(src));
        const inputPath = decodedPath !== writtenPath && !fs.existsSync(writtenPath) ? decodedPath : writtenPath;

        // The image is kept as it is when the file can not be read (a link to a missing file, a directory):
        // a broken image does not stop the build, as a missing PNG does not.
        const readSvg = Promise.resolve()
            .then(() => fs.readFile(inputPath))
            .catch(() => undefined);

        return readSvg.then((svgContext) => {
            if (svgContext === undefined) {
                return;
            }
            // @ts-expect-error
            const $ = cheerio.load(svgContext, { _useHtmlParser2: true, xmlMode: true });
            // Only the outer one: an <svg> can have other <svg> elements in it
            const $svg = $("svg").first();
            if ($svg.length === 0) {
                return;
            }
            if ($svg.attr("style")) {
                return;
            }
            removeSvgScripts($svg);
            $svg.attr("fill", "currentColor");
            $img.replaceWith($svg);
        });
    });
}

export default inlineSvg;
