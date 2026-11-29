// Shared spec of a HonKit Markdown parser.
// It runs the same inputs (./cases.js) against any parser that has the shape of @honkit/html's createParser():
// page, page.prepare, inline, summary, glossary, langs and readme.
// The results are written as snapshots of the calling test file, so two parsers can be compared
// by comparing their snapshot files.
//
// Usage in a vitest test file (describe/it/expect must be globals):
//
//     const { describeMarkdownParser } = require("<path>/markdown-legacy/spec");
//     describeMarkdownParser(require("@honkit/markdown-legacy"));
const cases = require("./cases");

/**
 * Show characters that a snapshot file cannot keep or that are hard to see.
 * Vitest writes line ends of snapshots as \n, so a \r in the source would disappear.
 * @param {string} source
 * @return {string}
 */
function visible(source) {
    return source.replace(/\r/g, "\\r").replace(/\u00a0/g, "\\u00a0");
}

/**
 * kramed writes an e-mail address as character references that it picks at random
 * (decimal or hexadecimal for each character), so the HTML changes on every run.
 * A run of two or more numeric character references is decoded to keep the snapshot stable.
 * @param {string} html
 * @return {string}
 */
function decodeNumericReferenceRuns(html) {
    return html.replace(/(?:&#(?:\d+|x[\da-f]+);){2,}/gi, (run) =>
        run.replace(/&#(x?)([\da-f]+);/gi, (_, hex, code) => String.fromCodePoint(parseInt(code, hex ? 16 : 10)))
    );
}

/**
 * @param {object} parser a parser created by @honkit/html's createParser()
 */
function describeMarkdownParser(parser) {
    describe("page: block Markdown to HTML", () => {
        for (const [syntax, syntaxCases] of Object.entries(cases.blocks)) {
            describe(syntax, () => {
                for (const [name, source] of syntaxCases) {
                    it(name, () => {
                        expect({
                            source: visible(source),
                            html: decodeNumericReferenceRuns(parser.page(source).content)
                        }).toMatchSnapshot();
                    });
                }
            });
        }
    });

    describe("inline: inline Markdown to HTML", () => {
        for (const [name, source] of cases.inline) {
            it(name, () => {
                expect({
                    source: visible(source),
                    html: decodeNumericReferenceRuns(parser.inline(source).content)
                }).toMatchSnapshot();
            });
        }
    });

    describe("page.prepare: raw blocks around code", () => {
        for (const [name, source] of cases.prepare) {
            it(name, () => {
                expect({ source: visible(source), prepared: parser.page.prepare(source) }).toMatchSnapshot();
            });
        }
    });

    const structureParsers = ["summary", "glossary", "langs", "readme"];
    for (const kind of structureParsers) {
        describe(`${kind}: parsed structure`, () => {
            for (const [name, source] of cases[kind]) {
                it(name, () => {
                    expect({ source: visible(source), parsed: parser[kind](source) }).toMatchSnapshot();
                });
            }
        });
    }
}

module.exports = {
    cases,
    describeMarkdownParser
};
