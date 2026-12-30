import path from "path";

import TemplateEngine from "../../models/templateEngine";
import renderTemplate from "../render";
import ConrefsLoader from "../conrefsLoader";

describe("ConrefsLoader", () => {
    const dirName = `${__dirname}/`;
    const fileName = path.join(dirName, "test.md");

    describe("Git", () => {
        const engine = new TemplateEngine({
            // @ts-expect-error: Expected 0 arguments, but got 1.
            loader: new ConrefsLoader(dirName),
        });

        test("should include content from git", () => {
            // @ts-expect-error ts-migrate(2554) FIXME: Expected 4 arguments, but got 3.
            return renderTemplate(
                engine,
                fileName,
                '{% include "git+https://gist.github.com/69ea4542e4c8967d2fa7.git/test.md" %}'
            ).then((out) => {
                expect(out.getContent()).toBe("Hello from git");
            });
        }, 60 * 1000);

        test("should handle deep inclusion (1)", () => {
            // @ts-expect-error ts-migrate(2554) FIXME: Expected 4 arguments, but got 3.
            return renderTemplate(
                engine,
                fileName,
                '{% include "git+https://gist.github.com/69ea4542e4c8967d2fa7.git/test2.md" %}'
            ).then((out) => {
                expect(out.getContent()).toBe("First Hello. Hello from git");
            });
        }, 60 * 1000);

        test("should handle deep inclusion (2)", () => {
            // @ts-expect-error ts-migrate(2554) FIXME: Expected 4 arguments, but got 3.
            return renderTemplate(
                engine,
                fileName,
                '{% include "git+https://gist.github.com/69ea4542e4c8967d2fa7.git/test3.md" %}'
            ).then((out) => {
                expect(out.getContent()).toBe("First Hello. Hello from git");
            });
        }, 60 * 1000);
    });

    describe("Local", () => {
        const engine = new TemplateEngine({
            // @ts-expect-error: Expected 0 arguments, but got 1.
            loader: new ConrefsLoader(dirName),
        });

        describe("Relative", () => {
            test("should resolve basic relative filepath", () => {
                // @ts-expect-error ts-migrate(2554) FIXME: Expected 4 arguments, but got 3.
                return renderTemplate(engine, fileName, '{% include "include.md" %}').then((out) => {
                    expect(out.getContent()).toBe("Hello World");
                });
            });

            test("should resolve basic parent filepath", () => {
                // @ts-expect-error ts-migrate(2554) FIXME: Expected 4 arguments, but got 3.
                return renderTemplate(
                    engine,
                    path.join(dirName, "hello/test.md"),
                    '{% include "../include.md" %}'
                ).then((out) => {
                    expect(out.getContent()).toBe("Hello World");
                });
            });
        });

        describe("Absolute", () => {
            test("should resolve absolute filepath", () => {
                // @ts-expect-error ts-migrate(2554) FIXME: Expected 4 arguments, but got 3.
                return renderTemplate(engine, fileName, '{% include "/include.md" %}').then((out) => {
                    expect(out.getContent()).toBe("Hello World");
                });
            });

            test("should resolve absolute filepath when in a directory", () => {
                // @ts-expect-error ts-migrate(2554) FIXME: Expected 4 arguments, but got 3.
                return renderTemplate(engine, path.join(dirName, "hello/test.md"), '{% include "/include.md" %}').then(
                    (out) => {
                        expect(out.getContent()).toBe("Hello World");
                    }
                );
            });
        });

        test.each([
            ["if", '{% if yes %}[{% include "include.md" %}]{% endif %}!', "[Hello World]!"],
            ["else", '{% if no %}a{% else %}{% include "include.md" %}{% endif %}!', "Hello World!"],
            ["elif", '{% if no %}a{% elif yes %}{% include "include.md" %}{% endif %}!', "Hello World!"],
            ["nested if", '{% if yes %}{% if yes %}{% include "include.md" %}{% endif %}{% endif %}!', "Hello World!"],
            ["for", '{% for i in list %}{{ i }}{% include "include.md" %};{% endfor %}', "1Hello World;2Hello World;"],
            [
                "for of an object",
                '{% for k, v in map %}{{ k }}{{ v }}{% include "include.md" %}{% else %}none{% endfor %}!',
                "a1Hello World!"
            ],
            ["for of an undefined value", '{% for i in nothing %}{% include "include.md" %}{% else %}none{% endfor %}', "none"],
            ["filter", '{% filter upper %}a{% if yes %}b{% include "include.md" %}{% endif %}c{% endfilter %}', "ABC"],
            ["raw", '{% raw %}{% include "include.md" %}{% endraw %}', '{% include "include.md" %}']
        ])("should wait for an include in: %s", async (_name, source, expected) => {
            const out = await renderTemplate(engine, fileName, source, { yes: true, list: [1, 2], map: { a: 1 } });
            expect(out.getContent()).toBe(expected);
        });
    });

    describe("transform", () => {
        function transform(filePath, source) {
            expect(typeof filePath).toBe("string");
            expect(typeof source).toBe("string");

            expect(filePath).toBe(path.resolve(__dirname, "include.md"));
            expect(source).toBe("Hello World");

            return `test-${source}-endtest`;
        }

        const engine = new TemplateEngine({
            // @ts-expect-error: Expected 0 arguments, but got 1.
            loader: new ConrefsLoader(dirName, transform),
        });

        test("should transform included content", () => {
            // @ts-expect-error ts-migrate(2554) FIXME: Expected 4 arguments, but got 3.
            return renderTemplate(engine, fileName, '{% include "include.md" %}').then((out) => {
                expect(out.getContent()).toBe("test-Hello World-endtest");
            });
        });
    });
});
