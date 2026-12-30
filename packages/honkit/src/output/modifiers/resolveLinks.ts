import path from "path";
import LocationUtils from "../../utils/location";
import editHTMLElement from "./editHTMLElement";

/**
 Resolve all HTML links:
 - /test.md in hello -> ../test.html

 @param {string} currentFile
 @param {Function(String) -> String} resolveFile
 @param {HTMLDom} $
 */
function resolveLinks(currentFile, resolveFile, $) {
    const currentDirectory = path.dirname(currentFile);

    return editHTMLElement($, "a", ($a) => {
        let href = $a.attr("href");

        // Don't change a tag without href
        if (!href) {
            return;
        }

        if (LocationUtils.isExternal(href) || LocationUtils.isProtocolRelative(href)) {
            $a.attr("target", "_blank");
            return;
        }

        // Split the path from the query string and the anchor: "page.md?q=1#anchor"
        // The query string is dropped, the anchor is added back after the resolution
        // Like url.parse() did, the spaces around the link are ignored and a backslash in the path is read as "/"
        href = LocationUtils.trimSpaces(href);
        const hashIndex = href.indexOf("#");
        const hash = hashIndex === -1 ? "" : href.slice(hashIndex);
        href = (hashIndex === -1 ? href : href.slice(0, hashIndex)).split("?")[0].replace(/\\/g, "/");

        if (href) {
            const absolute = LocationUtils.toAbsolute(href, currentDirectory, ".");
            const resolved = resolveFile(absolute);

            // Pages are keyed by their real file name, not the encoded one (my%20page.md).
            // Look the decoded name up only when the name as written is not a page,
            // so links to other files keep their escapes as written.
            const page = LocationUtils.areIdenticalPaths(resolved, absolute)
                ? resolveEncodedPage(href, currentDirectory, resolveFile)
                : undefined;

            // Convert back to relative
            href =
                page === undefined
                    ? LocationUtils.relative(currentDirectory, resolved)
                    : encodePathname(LocationUtils.relative(currentDirectory, page));
        }

        // Add back anchor
        href = href + encodeTabAndNewline(hash);

        $a.attr("href", href);
    });
}

/**
 * Resolve an encoded pathname to a page: "my%20page.md" -> "my page.html"
 * Returns undefined when the pathname is not encoded, or when the decoded file is not a page.
 */
function resolveEncodedPage(pathname: string, currentDirectory: string, resolveFile): string | undefined {
    const decoded = decodePathname(pathname);
    if (decoded === pathname) {
        return undefined;
    }

    // The decoded pathname is a file path, not a URL: a ":" in it is not a scheme (API%3Asetup.md)
    const file = LocationUtils.normalize(
        decoded.startsWith("/") ? LocationUtils.normalize(decoded).slice(1) : path.join(currentDirectory, decoded)
    );
    const resolved = resolveFile(file);
    return LocationUtils.areIdenticalPaths(resolved, file) ? undefined : resolved;
}

/**
 * Decode each segment of a pathname: "my%20page.md" -> "my page.md"
 * Returns the pathname as it is when it is malformed,
 * or when a decoded segment would add a path separator (%2F).
 */
function decodePathname(pathname: string): string {
    try {
        const segments = pathname.split("/").map((segment) => decodeURIComponent(segment));
        return segments.some((segment) => /[\\/]/.test(segment)) ? pathname : segments.join("/");
    } catch {
        return pathname;
    }
}

/**
 * Percent-encode the tab, LF and CR in an anchor: "#a\nb" -> "#a%0Ab"
 *
 * Browsers remove these characters from a URL before they parse it (WHATWG URL),
 * so `href="#\nTitle\n"` goes to "#Title" and does not reach the element with id="\nTitle\n".
 * Such ids come from headings written in HTML on several lines, as in the anchors plugin.
 * url.parse() encoded them until HonKit 7.0.3, so this keeps those links working.
 * Other characters are encoded by browsers in the same way, so the anchor is kept as written.
 * The path is not encoded: a newline there is a line break of the HTML ("assets/\nmanual.pdf"),
 * and browsers remove it to reach the file.
 */
function encodeTabAndNewline(href: string): string {
    return href.replace(/[\t\n\r]/g, encodeURIComponent);
}

function encodePathname(pathname: string): string {
    return pathname.split("/").map(encodeURIComponent).join("/");
}

export default resolveLinks;
