import path from "path";
import crc from "crc";
import editHTMLElement from "./editHTMLElement";
import fs from "../../utils/fs";
import LocationUtils from "../../utils/location";
import type cheerio from "cheerio";

/**
 * The extension of the file of a remote image: "https://example.com/logo.png?v=1" -> ".png"
 * The query string is not a part of it: the page would link to "<hash>.png?v=1", which is read as the file "<hash>.png".
 * An extension with other characters than letters and numbers is dropped, because it may not be a valid file name.
 */
function getExtension(src: string): string {
    const pathname = src.split(/[?#]/)[0];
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
                    // Only the src changes: the alt, the size and the other attributes are kept
                    $img.attr("src", LocationUtils.relative(currentDirectory, fileName));
                },
                () => {
                    // Keep the remote URL when the image can not be downloaded (e.g. 404).
                    // A failed download must not break the build.
                }
            );
    });
}

export default fetchRemoteImages;
