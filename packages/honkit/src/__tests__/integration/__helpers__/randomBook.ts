import fc from "fast-check";

/**
 * A random book for hostile-inputs.integration.test.ts.
 *
 * Random characters alone rarely reach the code behind the parsers,
 * so the parts are tags, attributes and URLs that the build handles, put together at random.
 * When a bug is found with a part that is not here, add the part.
 */

// No URL here can reach the network: a refused connection takes seconds on Windows.
const URLS = [
    ..."# . .. / // \\ ? % data: a.png a.svg /a.svg dir.svg a.svg?v=1 page.md page.md#a README.md __proto__ constructor".split(" "),
    ..."%00.svg %2F..%2F.svg ../../a.svg 😀.svg C:\\a.svg http:// http://[ http://[/a.svg //[/a.svg file:///a.svg mailto:a@b javascript:1".split(" "),
    "",
    " ",
    "a\nb.svg",
    "data:image/png;base64,iVBORw0KGgo=",
    "DATA:IMAGE/PNG;BASE64,a",
    "data:image/png,a",
    "data:image/svg+xml,%3Csvg/%3E"
];
const TAGS =
    "img a svg image h1 h2 code pre p div table td ul li br script style iframe noscript template textarea title html body math object video source".split(
        " "
    );
const ATTRIBUTES = "src href id class style fill name alt srcset target width xlink:href data-src".split(" ");
const TEXTS = ["term", "constructor", "__proto__", "<", "&lt;", "&#0;", "&#xD800;", "]]>", "<!--", "-->", "`", "```", "\0", "$$"];
const LINE_STARTS = ["", "", "# ", "## ", "- ", "* ", "> ", "1. ", "    ", "\t", "|", "```", "[^1]: ", "[x]: "];

const url = fc.oneof(
    { weight: 3, arbitrary: fc.constantFrom(...URLS) },
    fc.string({ unit: "grapheme", maxLength: 12 }),
    // A string can be a URL with a scheme only when it is one of the above
    fc.array(fc.constantFrom(..."/ . .. % # ? & \" \\ a svg .svg .md".split(" "), " "), { maxLength: 7 }).map((parts) => parts.join(""))
);
const text = fc.oneof(
    fc.constantFrom(...TEXTS),
    fc.string({ unit: "grapheme", maxLength: 20 }),
    fc.string({ unit: "binary", maxLength: 10 })
);
const attribute = fc
    .tuple(fc.constantFrom(...ATTRIBUTES), fc.option(url))
    .map(([name, value]) =>
        value === null ? name : `${name}="${value.replace(/&/g, "&amp;").replace(/"/g, "&quot;")}"`
    );

const { node } = fc.letrec<{ node: string }>((tie) => ({
    node: fc.oneof(
        { maxDepth: 4 },
        text,
        fc
            .record({
                tag: fc.constantFrom(...TAGS),
                attributes: fc.array(attribute, { maxLength: 3 }),
                children: fc.array(tie("node"), { maxLength: 3 }),
                end: fc.constantFrom("closed", "not closed", "self-closing")
            })
            .map(({ tag, attributes, children, end }) => {
                const start = ["<" + tag, ...attributes].join(" ");
                if (end === "self-closing") {
                    return `${start}/>`;
                }
                return `${start}>${children.join("")}${end === "closed" ? `</${tag}>` : ""}`;
            }),
        fc.tuple(fc.constantFrom("", "!"), text, url).map(([mark, label, href]) => `${mark}[${label}](${href})`)
    )
}));

/** An error in the template syntax stops the build on purpose, so the random text has none. */
const removeTemplateSyntax = (content: string) => content.replace(/\{(?=[{%#])/g, "(");
/** A front matter that is not valid YAML stops the build on purpose too. */
const removeFrontMatter = (content: string) => content.replace(/^\ufeff?(?=---|= yaml =)/, "a");

const markdown = fc
    .array(
        fc.tuple(fc.constantFrom(...LINE_STARTS), node).map((parts) => parts.join("")),
        { maxLength: 5 }
    )
    .chain((lines) => fc.constantFrom("\n", "\n\n", "\r\n").map((lineEnd) => lines.join(lineEnd)))
    .map((content) => removeFrontMatter(removeTemplateSyntax(content)));

/** The keys are the paths of the files, the values are their content. */
export const randomBook = fc
    .record({ readme: markdown, summary: markdown, glossary: markdown, page: markdown, asciidoc: markdown })
    .map(({ readme, summary, glossary, page, asciidoc }) => ({
        "README.md": readme,
        "SUMMARY.md": `* [Page](page.md)\n* [AsciiDoc](asciidoc.adoc)\n\n${summary}`,
        "GLOSSARY.md": glossary,
        "page.md": page,
        "asciidoc.adoc": asciidoc,
        "a.svg": "<svg/>",
        "dir.svg/a.txt": ""
    }));
