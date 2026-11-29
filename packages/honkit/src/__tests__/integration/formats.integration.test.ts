import fs from "fs";
import path from "path";
import { buildFixture, expectOutputToMatchSnapshot, getFixtureDir } from "./__helpers__/integration";

describe("formats", () => {
    it(
        "when the book is built with --format json, the output matches the snapshot",
        async () => {
            const { outputDir, cleanup } = await buildFixture("formats", { args: ["--format", "json"] });
            try {
                expectOutputToMatchSnapshot(outputDir, "formats-json");
            } finally {
                cleanup();
            }
        },
        60 * 1000
    );

    // `honkit pdf` (and epub, mobi) builds this HTML into a temporary directory, then runs ebook-convert of calibre.
    // `--format ebook` stops before ebook-convert, so this test does not need calibre.
    it(
        "when the book is built with --format ebook, the HTML for ebook-convert matches the snapshot",
        async () => {
            const { outputDir, cleanup } = await buildFixture("formats", { args: ["--format", "ebook"] });
            try {
                expectOutputToMatchSnapshot(outputDir, "formats-ebook");
                // The snapshot records only the name of an image, so check that the data URI is written as the same PNG.
                // The fixture image has the same bytes as the data URI in chapter/images.md.
                expect(fs.readFileSync(path.join(outputDir, "8f9086c9.png"))).toEqual(
                    fs.readFileSync(path.join(getFixtureDir("formats"), "images/pixel.png"))
                );
            } finally {
                cleanup();
            }
        },
        60 * 1000
    );
});
