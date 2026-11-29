import path from "path";
import { loadHtml } from '@honkit/html';
import resolveLinks from "../resolveLinks";

describe("resolveLinks", () => {
    function resolveFileBasic(href) {
        return `fakeDir/${href}`;
    }

    function resolveFileCustom(href) {
        if (path.extname(href) == ".md") {
            return `${href.slice(0, -3)}.html`;
        }

        return href;
    }

    describe("Absolute path", () => {
        const TEST = "<p>This is a <a href=\"/test/cool.md\"></a></p>";

        test("should resolve path starting by \"/\" in root directory", () => {
            const $ = loadHtml(TEST);

            return resolveLinks("hello.md", resolveFileBasic, $).then(() => {
                const link = $("a");
                expect(link.attr("href")).toBe("fakeDir/test/cool.md");
            });
        });

        test("should resolve path starting by \"/\" in child directory", () => {
            const $ = loadHtml(TEST);

            return resolveLinks("afolder/hello.md", resolveFileBasic, $).then(() => {
                const link = $("a");
                expect(link.attr("href")).toBe("../fakeDir/test/cool.md");
            });
        });
    });

    describe("Anchor", () => {
        test("should prevent anchors in resolution", () => {
            const TEST = "<p>This is a <a href=\"test/cool.md#an-anchor\"></a></p>";
            const $ = loadHtml(TEST);

            return resolveLinks("hello.md", resolveFileCustom, $).then(() => {
                const link = $("a");
                expect(link.attr("href")).toBe("test/cool.html#an-anchor");
            });
        });

        test("should ignore pure anchor links", () => {
            const TEST = "<p>This is a <a href=\"#an-anchor\"></a></p>";
            const $ = loadHtml(TEST);

            return resolveLinks("hello.md", resolveFileCustom, $).then(() => {
                const link = $("a");
                expect(link.attr("href")).toBe("#an-anchor");
            });
        });

        // Browsers remove the tab, LF and CR from a URL, so they must be encoded to reach the id
        test("should encode the tab, LF and CR in an anchor", () => {
            const $ = loadHtml('<a href="#%0A">x</a>');
            $("a").attr("href", "#\nheading\tin\rhtml\n-");

            return resolveLinks("hello.md", resolveFileCustom, $).then(() => {
                expect($("a").attr("href")).toBe("#%0Aheading%09in%0Dhtml%0A-");
            });
        });

        test("should encode the newline in an anchor of a link to another page", () => {
            const $ = loadHtml('<a href="#">x</a>');
            $("a").attr("href", "test/cool.md#a\nb");

            return resolveLinks("hello.md", resolveFileCustom, $).then(() => {
                expect($("a").attr("href")).toBe("test/cool.html#a%0Ab");
            });
        });

        test("should keep the newline in the path for browsers to remove it", () => {
            const $ = loadHtml('<a href="#">x</a>');
            $("a").attr("href", "assets/\nmanual.pdf#a\nb");

            return resolveLinks("hello.md", resolveFileCustom, $).then(() => {
                expect($("a").attr("href")).toBe("assets/\nmanual.pdf#a%0Ab");
            });
        });

        test("should keep other characters in an anchor as written", () => {
            const TEST = '<p><a href="#a b%20c&lt;日本語&gt;"></a></p>';
            const $ = loadHtml(TEST);

            return resolveLinks("hello.md", resolveFileCustom, $).then(() => {
                expect($("a").attr("href")).toBe("#a b%20c<日本語>");
            });
        });
    });

    describe("Query string", () => {
        test("should strip query string before resolution", () => {
            const TEST = "<p>This is a <a href=\"test/cool.md?q=1\"></a></p>";
            const $ = loadHtml(TEST);

            return resolveLinks("hello.md", resolveFileCustom, $).then(() => {
                const link = $("a");
                expect(link.attr("href")).toBe("test/cool.html");
            });
        });

        test("should strip query string and preserve anchor", () => {
            const TEST = "<p>This is a <a href=\"test/cool.md?q=1#an-anchor\"></a></p>";
            const $ = loadHtml(TEST);

            return resolveLinks("hello.md", resolveFileCustom, $).then(() => {
                const link = $("a");
                expect(link.attr("href")).toBe("test/cool.html#an-anchor");
            });
        });
    });

    describe("Query string and anchor", () => {
        test.each([
            ["test/cool.md#an-anchor?not-query", "test/cool.html#an-anchor?not-query"],
            ["test/cool.md?q=1#a#b", "test/cool.html#a#b"],
            ["test/cool.md?", "test/cool.html"],
            ["test/cool.md#", "test/cool.html#"],
            ["#an-anchor", "#an-anchor"],
            ["?q=1#an-anchor", "#an-anchor"],
            [" test/cool.md ", "test/cool.html"],
            [" #an-anchor ", "#an-anchor"],
            ["\t#an-anchor\n", "#an-anchor"],
            ["#an-anchor\u3000", "#an-anchor\u3000"],
            ["test\\cool.md#an\\anchor", "test/cool.html#an\\anchor"]
        ])("should resolve %s to %s", (href, expected) => {
            const $ = loadHtml("<p><a></a></p>");
            $("a").attr("href", href);

            return resolveLinks("hello.md", resolveFileCustom, $).then(() => {
                expect($("a").attr("href")).toBe(expected);
            });
        });
    });

    describe("Characters not allowed in URL", () => {
        test.each([
            ["my page.md", "my page.html"],
            ["my page.md#an-anchor", "my page.html#an-anchor"],
            ["a{b}.md", "a{b}.html"],
            ["my file.png", "my file.png"]
        ])("should resolve %s to %s as it is written", (href, expected) => {
            const $ = loadHtml("<p><a></a></p>");
            $("a").attr("href", href);

            return resolveLinks("hello.md", resolveFileCustom, $).then(() => {
                expect($("a").attr("href")).toBe(expected);
            });
        });
    });

    describe("Malformed external URL", () => {
        test.each(["http://example.com:99999/page.md", "http://exa mple.com/page.md", "https://"])(
            "should not resolve %s as a path",
            (href) => {
                const $ = loadHtml("<p><a></a></p>");
                $("a").attr("href", href);

                return resolveLinks("hello.md", resolveFileCustom, $).then(() => {
                    const link = $("a");
                    expect(link.attr("href")).toBe(href);
                    expect(link.attr("target")).toBe("_blank");
                });
            }
        );
    });

    describe("Custom Resolver", () => {
        const TEST = "<p>This is a <a href=\"/test/cool.md\"></a> <a href=\"afile.png\"></a></p>";

        test("should resolve path correctly for absolute path", () => {
            const $ = loadHtml(TEST);

            return resolveLinks("hello.md", resolveFileCustom, $).then(() => {
                const link = $("a").first();
                expect(link.attr("href")).toBe("test/cool.html");
            });
        });

        test("should resolve path correctly for absolute path (2)", () => {
            const $ = loadHtml(TEST);

            return resolveLinks("afodler/hello.md", resolveFileCustom, $).then(() => {
                const link = $("a").first();
                expect(link.attr("href")).toBe("../test/cool.html");
            });
        });
    });

    describe("Encoded path", () => {
        test("should resolve a page whose file name has a space", () => {
            const TEST = "<p>This is a <a href=\"my%20page.md\"></a></p>";
            const $ = loadHtml(TEST);
            const resolvePage = (href) => (href === "my page.md" ? "my page.html" : href);

            return resolveLinks("hello.md", resolvePage, $).then(() => {
                const link = $("a");
                expect(link.attr("href")).toBe("my%20page.html");
            });
        });

        // Only these files are pages. Any other path is returned as it is, like a copied asset.
        const pages = {
            "my page.md": "my page.html",
            "Field + Guide.md": "Field + Guide.html",
            "日本語.md": "日本語.html",
            "docs/a#b?.md": "docs/a#b?.html",
            "a%20b.md": "a%20b.html",
            "guide/API:setup.md": "guide/API:setup.html",
            "chapter one/target.md": "chapter one/target.html"
        };
        const resolvePages = (href) => pages[href] ?? href;
        const resolve = (href, currentFile = "hello.md") => {
            const $ = loadHtml(`<p><a href="${href}"></a></p>`);
            return resolveLinks(currentFile, resolvePages, $).then(() => $("a").attr("href"));
        };

        test("should resolve an encoded page written with a backslash separator", async () => {
            expect(await resolve("guide\\API%3Asetup.md")).toBe("guide/API%3Asetup.html");
        });

        test("should resolve a page with mixed escapes", async () => {
            expect(await resolve("Field%20%2B%20Guide.md")).toBe("Field%20%2B%20Guide.html");
            expect(await resolve("Field%20+%20Guide.md")).toBe("Field%20%2B%20Guide.html");
        });

        test("should resolve a page with an encoded non-ASCII name", async () => {
            expect(await resolve("%E6%97%A5%E6%9C%AC%E8%AA%9E.md")).toBe(
                "%E6%97%A5%E6%9C%AC%E8%AA%9E.html"
            );
            expect(await resolve("日本語.md")).toBe("日本語.html");
        });

        test("should encode reserved characters of the page name once", async () => {
            expect(await resolve("/docs/a%23b%3F.md#anchor", "docs/hello.md")).toBe("a%23b%3F.html#anchor");
        });

        test("should keep the escapes of a link to a file that is not a page", async () => {
            expect(await resolve("Field%20%2B%20Guide.pdf")).toBe("Field%20%2B%20Guide.pdf");
            expect(await resolve("my%20file.pdf")).toBe("my%20file.pdf");
            expect(await resolve("100%25.pdf")).toBe("100%25.pdf");
        });

        test("should prefer a page whose file name is the encoded one", async () => {
            expect(await resolve("a%20b.md")).toBe("a%20b.html");
        });

        test("should not treat an escaped slash as a directory", async () => {
            expect(await resolve("docs%2Fa%23b%3F.md")).toBe("docs%2Fa%23b%3F.md");
        });

        test("should resolve a sibling page with an encoded colon", async () => {
            expect(await resolve("API%3Asetup.md", "guide/intro.md")).toBe("API%3Asetup.html");
        });

        test("should not mix up an encoded folder with a folder whose name is the encoded one", async () => {
            expect(await resolve("/chapter%20one/target.md", "chapter%20one/intro.md")).toBe(
                "../chapter%20one/target.html"
            );
            expect(await resolve("target.md", "chapter one/intro.md")).toBe("target.html");
            expect(await resolve("/chapter%20one/target.md", "chapter one/intro.md")).toBe("target.html");
        });

        test("should not go above the book root with an encoded root-relative link", async () => {
            expect(await resolve("/docs/../../my%20page.md")).toBe("my%20page.html");
        });

        test("should keep a malformed escape as it is", async () => {
            expect(await resolve("100%.md")).toBe("100%.md");
        });
    });

    describe("External link", () => {
        const TEST = "<p>This is a <a href=\"http://www.github.com\">external link</a></p>";

        test("should have target=\"_blank\" attribute", () => {
            const $ = loadHtml(TEST);

            return resolveLinks("hello.md", resolveFileBasic, $).then(() => {
                const link = $("a");
                expect(link.attr("target")).toBe("_blank");
            });
        });
    });
});
