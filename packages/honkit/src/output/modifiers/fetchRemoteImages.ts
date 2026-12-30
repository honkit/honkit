import path from "path";
import crc from "crc";
import editHTMLElement from "./editHTMLElement";
import fs from "../../utils/fs";
import LocationUtils from "../../utils/location";
import type cheerio from "cheerio";

const IMAGE_EXTENSION = /\.(?:apng|avif|bmp|gif|ico|jpe?g|png|svg|tiff?|webp)$/i;

/**
 * The extension of the file of a remote image:
 * - "https://example.com/logo.png?v=1" -> ".png"
 * - "https://example.com/image.php?file=logo.png" -> ".png"
 *
 * The rest of the query string is not a part of it:
 * the page would link to "<hash>.png?v=1", which is read as the file "<hash>.png".
 */
function getExtension(src: string): string {
    // "&" separates the parameters of the query string, but it is a character of a file name in the path
    const [pathname, query = ""] = src.split("#")[0].split(/\?(.*)/s);
    const parameters = query.split("&");
    const name = [pathname, ...parameters].find((part) => IMAGE_EXTENSION.test(part));
    if (name) {
        return path.extname(name);
    }
    // Other characters may not be valid in a file name
    const extension = path.extname(pathname);
    return /^\.[a-z0-9]{1,10}$/i.test(extension) ? extension : "";
}

/**
 Fetch all remote images
 */

function fetchRemoteImages(rootFolder: string, currentFile: string, $: cheerio.CheerioAPI): Promise<any> {
    const currentDirectory = path.dirname(currentFile);

    return editHTMLElement($, "img", ($img) => {
        const src = $img.attr("src");

        if (!src || !LocationUtils.isExternal(src)) {
            return;
        }

        // We avoid generating twice the same PNG
        const hash = crc.crc32(src).toString(16);
        const fileName = hash + getExtension(src);
        const filePath = path.join(rootFolder, fileName);

        return fs
            .assertFile(filePath, () => {
                return fs.download(src, filePath);
            })
            .then(
                () => {
                    // Convert to relative
                    // The alt, the size and the other attributes are kept
                    $img.attr("src", LocationUtils.relative(currentDirectory, fileName));
                    // These choose another remote image instead of the downloaded one
                    $img.removeAttr("srcset").removeAttr("sizes");
                },
                () => {
                    // Keep the remote URL when the image can not be downloaded (e.g. 404).
                    // A failed download must not break the build.
                }
            );
    });
}

export default fetchRemoteImages;
