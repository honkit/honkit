import { loadHtml } from "@honkit/html";
import addHeadingId from "../addHeadingId";

/**
 * The ids of the headings of a page, after addHeadingId
 */
async function getIds(html: string): Promise<string[]> {
    const $ = loadHtml(html);
    await addHeadingId($);
    return $("h1,h2,h3,h4,h5,h6")
        .toArray()
        .map((heading) => $(heading).attr("id"));
}

describe("addHeadingId", () => {
    test("should add an ID if none", async () => {
        expect(await getIds("<h1>Hello World</h1><h2>Cool !!</h2>")).toEqual(["hello-world", "cool-"]);
    });

    test("should not change existing IDs", async () => {
        expect(await getIds('<h1 id="awesome">Hello World</h1>')).toEqual(["awesome"]);
    });

    // https://github.com/honkit/honkit/issues/286
    test("keeps _ in an id, as GitHub does", async () => {
        expect(await getIds("<h3>enum capabilities_t</h3><h3>__init__</h3>")).toEqual([
            "enum-capabilities_t",
            "__init__"
        ]);
    });

    test("removes characters that are not letters or numbers, as GitHub does", async () => {
        expect(
            await getIds("<h2>emoji 🎉 here</h2><h2>タイトル（かっこ）</h2><h2>CSS – make it pretty!</h2>")
        ).toEqual(["emoji--here", "タイトルかっこ", "css--make-it-pretty"]);
    });

    test("gives each heading of a page its own id", async () => {
        expect(await getIds("<h2>Example</h2><h2>Example</h2><h2>Example</h2><h2>Example 1</h2>")).toEqual([
            "example",
            "example-1",
            "example-2",
            "example-1-1"
        ]);
    });

    test("does not give the id that another heading has in the source", async () => {
        expect(await getIds('<h2>Intro</h2><h2 id="intro">Second</h2>')).toEqual(["intro-1", "intro"]);
    });

    test("adds no id to a heading whose text has no letter or number", async () => {
        expect(await getIds("<h2>🎉</h2><h2>Next</h2>")).toEqual([undefined, "next"]);
    });
});
