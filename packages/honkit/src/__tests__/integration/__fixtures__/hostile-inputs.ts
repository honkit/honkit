/**
 * The list of hostile inputs: books that are unusual, broken or made to break the build.
 * `hostile-inputs.integration.test.ts` builds each of them in every format.
 *
 * To report or fix a bug of this kind, add one entry here. No other test file is needed.
 * What HonKit should do with an input is decided by the rules in ../README.md ("Hostile inputs"), not case by case.
 */
export type HostileInput = {
    /** What the input is, and not what the bug was: "an image without a src" */
    name: string;
    /**
     * The files of the book. `page.md` is in SUMMARY.md.
     * README.md, SUMMARY.md and page.md have a default content, so write only the files that matter.
     * A path with "../" is a file next to the book.
     */
    files: Record<string, string>;
} & (
    | {
          /** The build succeeds in every format. */
          result: "builds";
          /** HTML that the page has in every format */
          contains?: string[];
          /** HTML that the page does not have in any format */
          notContains?: string[];
          /** The output has no page, because the summary does not list it. */
          withoutPage?: true;
      }
    | {
          /** The build fails in every format, with a message that tells the author what to fix. */
          result: "fails";
          message: RegExp;
      }
);

const page = (content: string) => ({ "page.md": content });
const summary = (content: string) => ({ "SUMMARY.md": `* [Readme](README.md)\n* [Page](page.md)\n${content}\n` });
const glossary = (content: string) => ({ "GLOSSARY.md": content, "page.md": "a term here" });

const SVG = `<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0"/></svg>`;

const images: HostileInput[] = [
    { name: "an image without a src", files: page(`<img alt="x">`), result: "builds", contains: [`<img alt="x">`] },
    { name: "an image with an empty src", files: page(`<img src="">`), result: "builds", contains: [`<img src="">`] },
    { name: "an image with a src without a value", files: page(`<img src>`), result: "builds" },
    { name: "an image with a space as its src", files: page(`<img src=" ">`), result: "builds" },
    {
        name: "a JPEG in a data URI",
        files: page(`<img src="data:image/jpeg;base64,/9j/4AAQ">`),
        result: "builds",
        contains: [`<img src="data:image/jpeg;base64,/9j/4AAQ">`]
    },
    {
        name: "an SVG in a data URI",
        files: page(`<img src="data:image/svg+xml;base64,PHN2Zy8+">`),
        result: "builds",
        contains: [`<img src="data:image/svg+xml;base64,PHN2Zy8+">`]
    },
    {
        name: "a PNG in a data URI that is not base64",
        files: page(`<img src="data:image/png,not-base64">`),
        result: "builds",
        contains: [`<img src="data:image/png,not-base64">`]
    },
    {
        name: "a PNG in a data URI in upper case",
        files: page(`<img src="DATA:IMAGE/PNG;BASE64,iVBORw0KGgo=">`),
        result: "builds"
    },
    {
        name: "a PNG in a data URI with a parameter",
        files: page(`<img src="data:image/png;name=a.png;base64,iVBORw0KGgo=">`),
        result: "builds"
    },
    { name: "a data URI without content", files: page(`<img src="data:">`), result: "builds" },
    {
        name: "an image whose PNG does not exist",
        files: page("![a](missing.png)"),
        result: "builds",
        contains: [`src="missing.png"`]
    },
    {
        name: "an image whose SVG does not exist",
        files: page("![a](missing.svg)"),
        result: "builds",
        contains: [`src="missing.svg"`]
    },
    { name: "an SVG outside of the book", files: page("![a](../../../missing.svg)"), result: "builds" },
    { name: "an SVG with a malformed escape in its name", files: page("![a](%E0%A4%A.svg)"), result: "builds" },
    { name: "an SVG with a null character in its name", files: page(`<img src="%00.svg">`), result: "builds" },
    {
        name: "an SVG file without an svg element",
        files: { ...page("![alt text](a.svg)"), "a.svg": "" },
        result: "builds",
        contains: [`alt="alt text"`]
    },
    {
        name: "an SVG file with an svg element in the svg element",
        files: { ...page("![a](a.svg)"), "a.svg": `<svg id="outer"><svg id="inner"></svg></svg>` },
        result: "builds"
    },
    { name: "a directory with the name of an SVG", files: { ...page("![a](a.svg)"), "a.svg/x.txt": "" }, result: "builds" },
    { name: "an SVG file that is not closed", files: { ...page("![a](a.svg)"), "a.svg": "<svg><g" }, result: "builds" },
    {
        name: "an SVG file with scripts",
        files: {
            ...page("![a](a.svg)"),
            "a.svg": `<svg onload="alert(1)"><script>alert(1)</script><a href="javascript:alert(1)">a</a></svg>`
        },
        result: "builds",
        notContains: ["alert(1)"]
    },
    { name: "an SVG file with a query string", files: { ...page("![a](a.svg?v=1)"), "a.svg": SVG }, result: "builds" },
    {
        name: "an image of another host without a scheme",
        files: page("![a](//example.invalid/a.png) ![b](//example.invalid/b.svg)"),
        result: "builds",
        contains: [`src="//example.invalid/a.png"`, `src="//example.invalid/b.svg"`]
    },
    {
        name: "an image with a malformed URL",
        files: page(`<img src="http://"><img src="http://[/a.svg">`),
        result: "builds",
        contains: [`src="http://"`, `src="http://[/a.svg"`]
    },
    {
        name: "an image with a scheme that is not HTTP",
        files: page(`<img src="file:///a.svg"><img src="mailto:a"><img src="C:\\a.svg">`),
        result: "builds"
    },
    { name: "an svg element in an svg element", files: page("<svg><svg></svg></svg>"), result: "builds" }
];

const links: HostileInput[] = [
    { name: "a link without a href", files: page(`<a name="x">y</a>`), result: "builds", contains: [`<a name="x">y</a>`] },
    { name: "a link with an empty href", files: page(`<a href="">y</a>`), result: "builds" },
    { name: "a link with a malformed escape", files: page("[a](%E0%A4%A)"), result: "builds" },
    { name: "a link to outside of the book", files: page("[a](../../../../a.md)"), result: "builds" },
    { name: "a link with the name of an object property", files: page("[a](__proto__) [b](constructor)"), result: "builds" },
    {
        name: "a link to another host without a scheme",
        files: page("[a](//example.com/x)"),
        result: "builds",
        contains: [`href="//example.com/x"`]
    }
];

const html: HostileInput[] = [
    { name: "an empty page", files: page(""), result: "builds" },
    { name: "a null character", files: page("a\0b"), result: "builds" },
    { name: "half of a surrogate pair", files: page("a\ud800b"), result: "builds" },
    { name: "tags that are not closed", files: page("<div><p><table><tr><td><script>"), result: "builds" },
    { name: "a comment that is not closed", files: page("<!-- a"), result: "builds" },
    { name: "a processing instruction and CDATA", files: page("<?php a ?>\n\n<![CDATA[ a ]]>"), result: "builds" },
    { name: "a whole HTML document", files: page("<html><head></head><body>a</body></html>"), result: "builds" },
    { name: "a heading without text", files: page("#\n\n## 😀"), result: "builds" },
    { name: "a heading with the name of an object property", files: page("# constructor\n\n# constructor"), result: "builds" },
    { name: "a code block with an unknown language", files: page("```constructor\na\n```\n\n```(\na\n```"), result: "builds" }
];

const frontMatter: HostileInput[] = [
    { name: "an empty front matter", files: page("---\n---\na"), result: "builds" },
    {
        name: "text between two rules at the top of the page",
        files: page("---\nhello\n---\na"),
        result: "builds",
        contains: ["hello", "<p>a</p>"]
    },
    { name: "a number between two rules at the top of the page", files: page("---\n1\n---\na"), result: "builds" },
    {
        name: "a list between two rules at the top of the page",
        files: page("---\n- hello\n\n---\na"),
        result: "builds",
        contains: ["<li>hello</li>"]
    },
    { name: "a front matter with values of an unexpected type", files: page("---\ntitle: [1]\ndescription: {a: 1}\n---\na"), result: "builds" },
    { name: "a front matter that is not valid YAML", files: page("---\na: b: c\n---\na"), result: "fails", message: /line 1, column 5/ }
];

const structure: HostileInput[] = [
    { name: "a summary entry with a link without a href", files: summary(`* <a name="x">T</a>`), result: "builds" },
    {
        name: "a summary entry with a named anchor before its text",
        files: { "SUMMARY.md": `<ul><li><a name="x"></a>Guide<ul><li><a href="page.md">Page</a></li></ul></li></ul>` },
        result: "builds"
    },
    {
        name: "a summary entry with a link that has only an image",
        files: {
            "SUMMARY.md": `<ul><li><a name="x">Guide</a><a href="#x"><img src="a.png"></a><ul><li><a href="page.md">Page</a></li></ul></li></ul>`
        },
        result: "builds"
    },
    { name: "a summary entry with an empty link", files: summary("* [a]()\n* []()"), result: "builds" },
    { name: "a summary entry with only an anchor", files: summary("* [a](#a)"), result: "builds" },
    { name: "a summary entry with a directory", files: summary("* [a](.)\n* [b](./)\n* [c](/)\n* [d](..)"), result: "builds" },
    { name: "a summary entry outside of the book", files: summary("* [a](../a.md)\n* [b](../../../b.md)"), result: "builds" },
    {
        name: "a summary entry with a file that exists outside of the book",
        files: { ...summary("* [a](../notes.md)"), "../notes.md": "a", "../notes.html": "written by hand" },
        result: "builds"
    },
    {
        name: "a summary entry with a file outside of the root of book.json",
        files: {
            "book.json": `{"root": "docs"}`,
            "notes.md": "a",
            "docs/README.md": "a",
            "docs/page.md": "a",
            "docs/SUMMARY.md": "* [Readme](README.md)\n* [Page](page.md)\n* [a](../notes.md)"
        },
        result: "builds"
    },
    {
        name: "a summary entry with another host without a scheme",
        files: summary("* [a](//example.com/x)"),
        result: "builds"
    },
    { name: "a summary entry with a malformed escape", files: summary("* [a](%E0%A4%A.md)\n* [b](%00.md)"), result: "builds" },
    { name: "an empty summary", files: { "SUMMARY.md": "" }, result: "builds", withoutPage: true },
    { name: "a readme that is a whole HTML document", files: { "README.md": "<html><body><h1>a</h1></body></html>" }, result: "builds" },
    {
        name: "a summary that is a whole HTML document",
        files: { "SUMMARY.md": `<html><head><title>a</title></head><body><ul><li><a href="page.md">a</a></li></ul></body></html>` },
        result: "builds",
        contains: ["Page"]
    },
    { name: "a glossary that is a whole HTML document", files: glossary("<html><body><h2>term</h2></body></html>"), result: "builds" },
    {
        name: "a glossary with a head tag in the text",
        files: glossary("## a\n\n<head> has the metadata.\n\n## term\n\nb"),
        result: "builds",
        contains: ["glossary-term"]
    },
    { name: "an empty glossary", files: glossary(""), result: "builds" },
    {
        name: "a glossary term without text",
        files: glossary("## \n\ndescription"),
        result: "builds",
        notContains: ["glossary-term"]
    },
    { name: "a glossary term with the characters of a regular expression", files: glossary("## a.*(\n\na\n\n## [$&\\\n\nb"), result: "builds" },
    { name: "a language that does not exist", files: { "LANGS.md": "* [en](en)" }, result: "fails", message: /ENOENT.*en/ },
    { name: "a language without a link", files: { "LANGS.md": "* <a>en</a>" }, result: "builds" }
];

const templates: HostileInput[] = [
    { name: "a variable that does not exist", files: page("a{{ a.b.c }}"), result: "builds" },
    { name: "template syntax in inline code", files: page("`{{ a b }}` `{% a %}`"), result: "builds", contains: ["{{ a b }}", "{% a %}"] },
    { name: "a variable tag that is not closed", files: page("{{ a"), result: "fails", message: /page\.md[^]*expected variable end/ },
    { name: "a tag that does not exist", files: page("{% a %}"), result: "fails", message: /page\.md[^]*unknown block tag: a/ },
    { name: "an include of a file that does not exist", files: page(`{% include "a.md" %}`), result: "fails", message: /page\.md[^]*ENOENT/ }
];

export const hostileInputs: Record<string, HostileInput[]> = { images, links, html, frontMatter, structure, templates };
