import { loadHtml } from '@honkit/html';
import path from "path";
import fs from "fs";
import { createTmpDirWithRealPath } from "../../../fs/tmpdir";

import inlineSvg from "../inlineSvg";
import modifyHTML from "../modifyHTML";

describe("inlineSvg", () => {
    let dir: string;
    let svgPath;
    beforeEach(() => {
        dir = createTmpDirWithRealPath("honkit-inline-svg-test-");
        svgPath = path.join(dir, "test.svg");
    });

    test("should inline svg icons", () => {
        const svg =
            '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="100" version="1.1"><rect width="200" height="100" stroke-width="6"/></svg>';
        const $ = loadHtml('<img src="test.svg"/>');
        return fs.promises
            .writeFile(svgPath, svg)
            .then(() => {
                return inlineSvg(dir, "index.html", $);
            })
            .then(() => {
                expect($("svg").attr("fill")).toBe("currentColor");
            });
    });

    test("should not inline svgs with style tags", () => {
        const svg =
            '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="100" version="1.1" style="background-color:red"><rect width="200" height="100" stroke="black" stroke-width="6" fill="green"/></svg>';
        const $ = loadHtml('<img src="test.svg"/>');
        return fs.promises
            .writeFile(svgPath, svg)
            .then(() => {
                return inlineSvg(dir, "index.html", $);
            })
            .then(() => {
                expect($("svg").length).toBe(0);
            });
    });

    test("should keep external svg that could not be downloaded", async () => {
        const url = "https://images.example.org/logo.svg";
        const $ = loadHtml(`<img src="${url}"/>`);
        await inlineSvg(dir, "index.html", $);
        expect($("img").attr("src")).toBe(url);
    });

    describe("scripts", () => {
        // The page is written and read again as in a build, because the danger is what the reader parses
        async function inline(content: string) {
            await fs.promises.writeFile(svgPath, `<svg xmlns:xlink="http://www.w3.org/1999/xlink">${content}</svg>`);
            let html = "";
            const page = { getContent: () => '<img src="test.svg">', set: (_: string, value: string) => (html = value) };
            await modifyHTML(page, [inlineSvg.bind(null, dir, "index.html")]);
            return html.replace(/^<svg[^>]*>|<\/svg>$/g, "").replace(/<(\w+)([^>]*)\/>/g, "<$1$2></$1>");
        }

        test.each([
            ["a script", "<script>alert(1)</script>", ""],
            ["a script in upper case", "<SCRIPT>alert(1)</SCRIPT>", ""],
            ["a script with a prefix", `<x:script xmlns:x="http://www.w3.org/2000/svg">alert(1)</x:script>`, ""],
            ["an event handler", `<g onclick="alert(1)" ONLOAD="alert(1)" id="a"></g>`, `<g id="a"></g>`],
            ["a javascript: link", `<a href="javascript:alert(1)">a</a>`, "<a>a</a>"],
            ["a link with another prefix", `<a x:href="java&#10;script:alert(1)">a</a>`, "<a>a</a>"],
            ["a link to a data URI", `<a xlink:href="data:text/html,a">a</a>`, "<a>a</a>"],
            ["an animation of a link", `<a><set attributeName="xlink:href" to="javascript:alert(1)"/>a</a>`, "<a>a</a>"],
            ["an iframe", `<foreignObject><iframe src="a.html"></iframe></foreignObject>`, "<foreignObject></foreignObject>"],
            ["a comment that ends early in HTML", "<!-- --!><script>alert(1)</script> -->", ""],
            [
                "an element in the CDATA of a style",
                "<style><![CDATA[</style><img src=x>]]></style>",
                "<style>&lt; /style&gt;&lt; img src=x&gt;</style>"
            ],
            [
                "an element in a style that is HTML",
                "<foreignObject><div><style>&lt;/style>&lt;img src=x></style></div></foreignObject>",
                "<foreignObject><div><style>< /style>< img src=x></style></div></foreignObject>"
            ]
        ])("removes %s", async (_, content, expected) => {
            expect(await inline(content)).toBe(expected);
        });

        test("keeps text that looks like a script as text", async () => {
            const escaped = "<text>&lt;script&gt;alert(1)&lt;/script&gt;</text>";
            expect(await inline(escaped)).toBe(escaped);
            expect(await inline("<text><![CDATA[<script>alert(1)</script>]]></text>")).toBe(escaped);
        });

        test.each([
            [`<style>.a &gt; .b { fill: red }</style>`],
            [`<defs><linearGradient id="a"><stop offset="0"></stop></linearGradient></defs>`],
            [`<use xlink:href="#a"></use><use href="icons.svg#b"></use>`],
            [`<a href="https://example.com/?a=b:c"><text x="1">a</text></a><a href="page.html#a:b">b</a>`],
            [`<image href="data:image/png;base64,iVBORw0KGgo="></image>`],
            [`<animate attributeName="opacity" values="0;1"></animate>`],
            [`<foreignObject><div xmlns="http://www.w3.org/1999/xhtml" style="color: red">label</div></foreignObject>`]
        ])("keeps %s", async (content) => {
            expect(await inline(content)).toBe(content);
        });

        test("keeps a style with < in it", async () => {
            const css = "@media (400px<width) and (width <= 600px) { a { fill: red } }";
            expect(await inline(`<style><![CDATA[<!-- ${css} -->]]></style>`)).toBe(
                "<style> @media (400px&lt; width) and (width &lt;= 600px) { a { fill: red } } --&gt;</style>"
            );
        });

        test("keeps the text of a style in CDATA", async () => {
            expect(await inline("<style><![CDATA[.a > .b { fill: red }]]></style>")).toBe(
                "<style>.a &gt; .b { fill: red }</style>"
            );
        });
    });
});
