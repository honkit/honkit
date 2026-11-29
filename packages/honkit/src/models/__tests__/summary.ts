import Summary from "../summary";
import File from "../file";
import LocationUtils from "../../utils/location";
describe("Summary", () => {
    const summary = Summary.createFromParts(new File(), [
        {
            articles: [
                // 1.1
                {
                    title: "My First Article",
                    ref: "README.md",
                },
                // 1.2
                {
                    title: "My Second Article",
                    ref: "article.md",
                },
                // 1.3
                {
                    title: "My Third Article with anchor",
                    ref: "article-anchor.md",
                    articles: [
                        {
                            title: "Article with anchor",
                            ref: "article-anchor.md#anchor",
                        },
                    ],
                },
                // 1.4
                {
                    title: "Article without ref",
                },
                // 1.5
                {
                    title: "Article with absolute ref",
                    ref: "https://google.fr",
                },
            ],
        },
        {
            title: "Test",
        },
    ]);

    describe("createFromEntries", () => {
        test("must add all parts", () => {
            const parts = summary.getParts();
            expect(parts.size).toBe(2);
        });
    });

    describe("getNextArticle", () => {
        it("return next article", () => {
            const nextArticle = summary.getNextArticle("1.1");
            expect(nextArticle.getLevel()).toBe("1.2");
        });

        it("ignore anchor article", () => {
            const nextArticle = summary.getNextArticle("1.3"); // next is anchor
            expect(nextArticle.getLevel()).toBe("1.4");
        });
    });

    describe("getPrevArticle", () => {
        it("return prev article", () => {
            const prevArticle = summary.getPrevArticle("1.2");
            expect(prevArticle.getLevel()).toBe("1.1");
        });

        it("ignore anchor article", () => {
            const prevArticle = summary.getPrevArticle("1.4");
            expect(prevArticle.getLevel()).toBe("1.3");
        });
    });
    describe("getByLevel", () => {
        test("can return a Part", () => {
            const part = summary.getByLevel("1");

            expect(part).toBeDefined();
            expect(part.getArticles().size).toBe(5);
        });

        test("can return a Part (2)", () => {
            const part = summary.getByLevel("2");

            expect(part).toBeDefined();
            expect(part.getTitle()).toBe("Test");
            expect(part.getArticles().size).toBe(0);
        });

        test("can return an Article", () => {
            const article = summary.getByLevel("1.1");

            expect(article).toBeDefined();
            expect(article.getTitle()).toBe("My First Article");
        });
    });

    describe("getByPath", () => {
        test("return correct article", () => {
            const article = summary.getByPath("README.md");

            expect(article).toBeDefined();
            expect(article.getTitle()).toBe("My First Article");
        });

        test("return correct article", () => {
            const article = summary.getByPath("article.md");

            expect(article).toBeDefined();
            expect(article.getTitle()).toBe("My Second Article");
        });

        test("return undefined if not found", () => {
            const article = summary.getByPath("NOT_EXISTING.md");

            expect(article).toBeFalsy();
        });
    });

    describe("lookup index", () => {
        // Reference implementations: the linear scans used before the index was added (#245)
        const allArticles = (target: Summary) => target.getArticlesAsList().toArray();
        const referenceByPath = (target: Summary, filePath: string) =>
            allArticles(target).find((article) => {
                const articlePath = article.getPath();
                return articlePath && LocationUtils.areIdenticalPaths(articlePath, filePath);
            }) ?? null;
        const referenceNext = (target: Summary, level: string) => {
            const articles = allArticles(target);
            const position = articles.findIndex((article) => article.getLevel() === level);
            if (position === -1) return null;
            return articles.slice(position + 1).find((article) => !article.hasAnchor()) ?? null;
        };
        const referencePrev = (target: Summary, level: string) => {
            let prev;
            for (const article of allArticles(target)) {
                if (article.getLevel() == level) break;
                if (!article.hasAnchor()) prev = article;
            }
            return prev;
        };

        const nested = Summary.createFromParts(new File(), [
            {
                articles: [
                    { title: "Intro", ref: "README.md" },
                    {
                        title: "Chapter",
                        ref: "chapter/README.md",
                        articles: [
                            { title: "Section", ref: "chapter/section.md" },
                            { title: "Section anchor", ref: "chapter/section.md#part" },
                            { title: "Duplicate", ref: "./chapter/section.md" },
                            { title: "Group only" }
                        ]
                    },
                    { title: "External", ref: "https://example.com" }
                ]
            },
            {
                title: "Part 2",
                articles: [{ title: "Last", ref: "last.md" }]
            }
        ]);
        const levels = allArticles(nested).map((article) => article.getLevel());

        test("getByPath matches the linear scan for every path, including non-normalized ones", () => {
            const paths = [
                "README.md",
                "chapter/README.md",
                "chapter/section.md",
                "./chapter/section.md",
                "chapter//section.md",
                "last.md",
                "missing.md"
            ];
            for (const filePath of paths) {
                expect(nested.getByPath(filePath)).toBe(referenceByPath(nested, filePath));
            }
        });

        test("getByPath returns the first article when several share a path", () => {
            expect(nested.getByPath("chapter/section.md").getTitle()).toBe("Section");
        });

        test("getNextArticle and getPrevArticle match the linear scan for every level", () => {
            for (const level of [...levels, "9.9"]) {
                expect(nested.getNextArticle(level)).toBe(referenceNext(nested, level));
                expect(nested.getPrevArticle(level)).toBe(referencePrev(nested, level));
            }
        });

        test("getPrevArticle returns the last article without an anchor for an unknown level", () => {
            expect(nested.getPrevArticle("9.9").getTitle()).toBe("Last");
        });

        test("a modified summary gets its own index", () => {
            expect(nested.getByPath("last.md")).toBeTruthy();
            const modified = Summary.createFromParts(new File(), [{ articles: [{ title: "Other", ref: "other.md" }] }]);
            expect(modified.getByPath("last.md")).toBeFalsy();
            expect(modified.getByPath("other.md").getTitle()).toBe("Other");
        });
    });

    describe("toText", () => {
        test("return as markdown", () => {
            return summary.toText(".md").then((text) => {
                expect(text).toContain("# Summary");
            });
        });
    });
});
