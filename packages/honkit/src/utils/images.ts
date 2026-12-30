import fs from "./fs";

// Converts a inline data: to png file
function convertInlinePNG(source, dest) {
    const match = typeof source === "string" ? /^data:image\/png;base64,/i.exec(source) : null;
    if (!match) return Promise.reject(new Error("Source is not a PNG data-uri"));

    const base64data = source.slice(match[0].length);
    const buf = Buffer.from(base64data, "base64");

    return fs.writeFile(dest, buf).then(() => {
        if (fs.existsSync(dest)) return;

        throw new Error(`Error converting ${source} into ${dest}`);
    });
}

export default {
    convertInlinePNG: convertInlinePNG
};
