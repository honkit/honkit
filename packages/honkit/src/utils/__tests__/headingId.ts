import { createHeadingSlugger, listChangedHeadingIds } from "../headingId";

describe("createHeadingSlugger", () => {
    it("makes the id of a heading as GitHub does", () => {
        const slugger = createHeadingSlugger();
        expect(slugger.slug("Hello World")).toBe("hello-world");
        expect(slugger.slug("enum capabilities_t")).toBe("enum-capabilities_t");
        expect(slugger.slug("What's new?")).toBe("whats-new");
        expect(slugger.slug("日本語の 見出し")).toBe("日本語の-見出し");
    });

    it("adds a number to the id of a text that it had before", () => {
        const slugger = createHeadingSlugger();
        expect([slugger.slug("Example"), slugger.slug("Example"), slugger.slug("Example")]).toEqual([
            "example",
            "example-1",
            "example-2"
        ]);
    });

    it("gives no id for a text without a letter or a number", () => {
        const slugger = createHeadingSlugger();
        expect([slugger.slug("🎉"), slugger.slug("!!!"), slugger.slug("🎉")]).toEqual(["", "", ""]);
    });

    it("does not give a reserved id", () => {
        const slugger = createHeadingSlugger();
        slugger.reserve("example");
        expect(slugger.slug("Example")).toBe("example-1");
    });
});

describe("listChangedHeadingIds", () => {
    const list = (html: string) => Object.fromEntries(listChangedHeadingIds(html));

    it("lists the old id and the new id of a heading whose id changed", () => {
        expect(list("<h2>The post_new view</h2><h2>Party 🎉 time</h2><h2>Setup</h2>")).toEqual({
            "the-postnew-view": "the-post_new-view",
            "party-🎉-time": "party--time"
        });
    });

    it("leaves out a heading that has an id in the source", () => {
        expect(list('<h2 id="post_new">The post_new view</h2>')).toEqual({});
    });

    it("lists the first heading, when several headings had the same old id", () => {
        // A link with "#ab" went to the first heading
        expect(list("<h2>a_b</h2><h2>a_b</h2>")).toEqual({ ab: "a_b" });
        // The first heading keeps its id, so a link with "#ab" is not changed
        expect(list("<h2>a.b</h2><h2>a_b</h2>")).toEqual({});
    });

    it("leaves out a heading without a new id", () => {
        // The text has no letter or number, so a link with "#🎉" has no id to go to
        expect(list("<h2>🎉</h2>")).toEqual({});
    });

    it("leaves out an old id that is a new id of the page", () => {
        // "#ab" can be a link to the second heading that is already right
        expect(list("<h2>a_b</h2><h2>ab</h2>")).toEqual({});
    });
});
