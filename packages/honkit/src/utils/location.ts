import path from "path";

/**
 * Remove the spaces around a URL as browsers do for `href=" #anchor "`.
 * Only C0 controls and the space (U+0000 to U+0020) are removed: U+3000 is a part of the URL.
 */
function trimSpaces(href: string): string {
    // oxlint-disable-next-line no-control-regex -- C0 controls are intentionally matched
    return href.replace(/^[\u0000-\u0020]+|[\u0000-\u0020]+$/g, "");
}

/**
 * Return the scheme of a URL in lower case: "https://example.com" -> "https"
 * Return undefined when the href has no scheme (relative path, anchor, "//example.com").
 *
 * This only looks at the scheme syntax of RFC 3986 section 3.1 and does not validate the rest,
 * because `new URL()` can not tell a relative path from a malformed absolute URL: both throw.
 * A malformed absolute URL like "http://example.com:99999/" is still not a path in the book.
 */
function getScheme(href: unknown): string | undefined {
    if (typeof href !== "string") {
        return undefined;
    }
    // Trim before the check, because browsers read `href=" https://example.com"` as an absolute URL
    const match = /^([a-z][a-z0-9+.-]*):/i.exec(trimSpaces(href));
    return match ? match[1].toLowerCase() : undefined;
}

// Is the url an external url
function isExternal(href) {
    const scheme = getScheme(href);
    return scheme !== undefined && scheme !== "data";
}

/**
 * Is the url a "protocol-relative" url: "//example.com/logo.png"
 * Browsers read it as a URL of another host, not as a path from the root of the book.
 */
function isProtocolRelative(href: unknown): boolean {
    return typeof href === "string" && trimSpaces(href).startsWith("//");
}

// Is the url an iniline data-uri
function isDataURI(href) {
    return getScheme(href) === "data";
}

// Inverse of isExternal
function isRelative(href) {
    return !isExternal(href);
}

// Return true if the link is an achor
function isAnchor(href) {
    // Trim before the check, because browsers read `href=" #anchor"` as a link to "#anchor"
    return typeof href === "string" && trimSpaces(href).startsWith("#");
}

// Normalize a path to be a link
function normalize(s) {
    return path.normalize(s).replace(/\\/g, "/");
}

/**
 * Flatten a path, it removes the leading "/"
 *
 * @param {string} href
 * @return {string}
 */
function flatten(href) {
    href = normalize(href);
    if (href[0] == "/") {
        href = normalize(href.slice(1));
    }

    return href;
}

/**
 * Convert a relative path to absolute
 *
 * @param {string} _href
 * @param {string} dir: directory parent of the file currently in rendering process
 * @param {string} outdir: directory parent from the html output
 * @return {string}
 */
function toAbsolute(_href, dir, outdir) {
    if (isExternal(_href) || isDataURI(_href)) {
        return _href;
    }

    outdir = outdir == undefined ? dir : outdir;

    _href = normalize(_href);
    dir = normalize(dir);
    outdir = normalize(outdir);

    // Path "_href" inside the base folder
    let hrefInRoot = normalize(path.join(dir, _href));
    if (_href[0] == "/") {
        hrefInRoot = normalize(_href.slice(1));
    }

    // Make it relative to output
    _href = path.relative(outdir, hrefInRoot);

    // Normalize windows paths
    _href = normalize(_href);

    return _href;
}

/**
 * Convert an absolute path to a relative path for a specific folder (dir)
 * ('test/', 'hello.md') -> '../hello.md'
 *
 * @param {string} dir: current directory
 * @param {string} file: absolute path of file
 * @return {string}
 */
function relative(dir, file) {
    const isDirectory = file.slice(-1) === "/";
    return normalize(path.relative(dir, file)) + (isDirectory ? "/" : "");
}

/**
 * Convert an absolute path to a relative path for a specific folder (dir)
 * ('test/test.md', 'hello.md') -> '../hello.md'
 *
 * @param {string} baseFile: current file
 * @param {string} file: absolute path of file
 * @return {string}
 */
function relativeForFile(baseFile, file) {
    return relative(path.dirname(baseFile), file);
}

/**
 * Compare two paths, return true if they are identical
 * ('README.md', './README.md') -> true
 *
 * @param {string} p1: first path
 * @param {string} p2: second path
 * @return {boolean}
 */
function areIdenticalPaths(p1, p2) {
    return normalize(p1) === normalize(p2);
}

export default {
    areIdenticalPaths: areIdenticalPaths,
    isDataURI: isDataURI,
    isExternal: isExternal,
    isProtocolRelative: isProtocolRelative,
    isRelative: isRelative,
    isAnchor: isAnchor,
    trimSpaces: trimSpaces,
    normalize: normalize,
    toAbsolute: toAbsolute,
    relative: relative,
    relativeForFile: relativeForFile,
    flatten: flatten
};
