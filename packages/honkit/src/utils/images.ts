import fs from "./fs";

// The scheme, the media type and "base64" are case-insensitive, and the media type can have parameters.
// Spaces around the URL are ignored, as browsers do.
const INLINE_PNG = /^\s*data:image\/png(?:;[^;,]*)*;base64,/i;

// Is it a PNG in a data URI that can be written as a file
function isInlinePNG(source: unknown): source is string {
    return typeof source === "string" && INLINE_PNG.test(source);
}

// A data URI is a URL, so its base64 can have escapes: "%2B" is "+"
function decodeEscapes(data: string): string {
    return data.replace(/%[0-9a-f]{2}/gi, (escape) => String.fromCharCode(parseInt(escape.slice(1), 16)));
}

// Converts a inline data: to png file
function convertInlinePNG(source, dest) {
    if (!isInlinePNG(source)) return Promise.reject(new Error("Source is not a PNG data-uri"));

    const buf = Buffer.from(decodeEscapes(source.slice(source.indexOf(",") + 1)), "base64");

    return fs.writeFile(dest, buf).then(() => {
        if (fs.existsSync(dest)) return;

        throw new Error(`Error converting ${source} into ${dest}`);
    });
}

export default {
    isInlinePNG: isInlinePNG,
    convertInlinePNG: convertInlinePNG
};
