import { expect, getMain, getPageHeading, test, waitForThemeReady } from "../helpers";

test.beforeEach(async ({ page }) => {
    await page.goto("book/");
    await waitForThemeReady(page);
});

test("typing a word in the search box lists the pages that contain the word", async ({ page }) => {
    await page.getByRole("search").getByRole("textbox").fill("zephyrine");

    const results = getMain(page).getByRole("listitem");
    await expect(results).toHaveCount(1);
    await expect(results.getByRole("link")).toHaveText("Section 1.1");
});

test("clicking a search result opens the page", async ({ page }) => {
    await page.getByRole("search").getByRole("textbox").fill("zephyrine");
    await getMain(page).getByRole("listitem").getByRole("link", { name: "Section 1.1" }).click();

    await expect(getPageHeading(page)).toHaveText("Section 1.1");
    await expect(page).toHaveURL(/\/book\/chapter1\/section1\.html/);
});

test("clearing the search box shows the page content again", async ({ page }) => {
    const searchBox = page.getByRole("search").getByRole("textbox");
    await searchBox.fill("zephyrine");
    await expect(getMain(page).getByRole("listitem")).toHaveCount(1);

    await searchBox.fill("");

    await expect(getPageHeading(page)).toHaveText("Introduction");
});

test("opening a page with the q query parameter runs the search", async ({ page }) => {
    await page.goto("book/?q=zephyrine");
    await waitForThemeReady(page);

    await expect(page.getByRole("search").getByRole("textbox")).toHaveValue("zephyrine");
    await expect(getMain(page).getByRole("listitem").getByRole("link")).toHaveText("Section 1.1");
});

test("the search results heading shows the number of results and the query", async ({ page }) => {
    await page.getByRole("search").getByRole("textbox").fill("zephyrine");

    await expect(getMain(page).getByRole("heading", { level: 1 })).toHaveText('1 results matching "zephyrine"');
});

test("searching a word that no page contains shows that there are no results", async ({ page }) => {
    await page.getByRole("search").getByRole("textbox").fill("qwxyzzyq");

    await expect(getMain(page).getByRole("heading", { level: 1 })).toHaveText('No results matching "qwxyzzyq"');
    await expect(getMain(page).getByRole("listitem")).toHaveCount(0);
});

test("leaving the search box adds the query to the URL as the q query parameter", async ({ page }) => {
    const searchBox = page.getByRole("search").getByRole("textbox");
    await searchBox.fill("zephyrine");
    await searchBox.blur();

    await expect(page).toHaveURL(/\/book\/\?q=zephyrine$/);
});

test("going back after opening a search result shows the search results again", async ({ page }) => {
    const searchBox = page.getByRole("search").getByRole("textbox");
    await searchBox.fill("zephyrine");
    await getMain(page).getByRole("listitem").getByRole("link", { name: "Section 1.1" }).click();
    await expect(getPageHeading(page)).toHaveText("Section 1.1");

    await page.goBack();

    await expect(page).toHaveURL(/\/book\/\?q=zephyrine$/);
    await expect(searchBox).toHaveValue("zephyrine");
    await expect(getMain(page).getByRole("listitem").getByRole("link")).toHaveText("Section 1.1");
});

test("a search result opened from a page in a subdirectory links to the page of the result", async ({ page }) => {
    await page.goto("book/chapter2/section1.html");
    await waitForThemeReady(page);

    await page.getByRole("search").getByRole("textbox").fill("zephyrine");
    await getMain(page).getByRole("listitem").getByRole("link", { name: "Section 1.1" }).click();

    await expect(page).toHaveURL(/\/book\/chapter1\/section1\.html$/);
    await expect(getPageHeading(page)).toHaveText("Section 1.1");
});

test("opening a page in a subdirectory with the q query parameter runs the search", async ({ page }) => {
    await page.goto("book/chapter2/section1.html?q=zephyrine");
    await waitForThemeReady(page);

    await expect(page.getByRole("search").getByRole("textbox")).toHaveValue("zephyrine");
    await expect(getMain(page).getByRole("listitem").getByRole("link")).toHaveText("Section 1.1");
});

test.describe("Japanese book", () => {
    test.beforeEach(async ({ page }) => {
        await page.goto("multilingual/ja/");
        await waitForThemeReady(page);
    });

    test("typing a Japanese word separated by spaces lists the page that contains the word", async ({ page }) => {
        await page.getByRole("search").getByRole("textbox").fill("全文検索");

        const results = getMain(page).getByRole("listitem");
        await expect(results).toHaveCount(1);
        await expect(results.getByRole("link")).toHaveText("検索のページ");
    });

    test("typing the beginning of a Japanese sentence lists the pages that start a sentence with it", async ({
        page
    }) => {
        // The index splits text only at spaces, and a query matches the beginning of a word.
        // "日本語" is the beginning of "日本語のはじめに" and "日本語の本文です。" on the introduction page.
        await page.getByRole("search").getByRole("textbox").fill("日本語");

        const results = getMain(page).getByRole("listitem");
        await expect(results).toHaveCount(1);
        await expect(results.getByRole("link")).toHaveText("日本語のはじめに");
    });

    test("typing a Japanese word from the middle of a sentence without spaces lists no pages", async ({ page }) => {
        // Current behavior: a sentence without spaces is one word in the index,
        // so a word from its middle does not match.
        await page.getByRole("search").getByRole("textbox").fill("区切られて");

        await expect(getMain(page).getByRole("heading", { level: 1 })).toContainText("区切られて");
        await expect(getMain(page).getByRole("listitem")).toHaveCount(0);
    });

    test("searching in the Japanese book does not list pages of the English book", async ({ page }) => {
        await page.getByRole("search").getByRole("textbox").fill("English");

        await expect(getMain(page).getByRole("heading", { level: 1 })).toContainText("English");
        await expect(getMain(page).getByRole("listitem")).toHaveCount(0);
    });

    test("opening a page with a percent-encoded Japanese q query parameter runs the search", async ({ page }) => {
        await page.goto(`multilingual/ja/?q=${encodeURIComponent("全文検索")}`);
        await waitForThemeReady(page);

        await expect(page.getByRole("search").getByRole("textbox")).toHaveValue("全文検索");
        await expect(getMain(page).getByRole("listitem").getByRole("link")).toHaveText("検索のページ");
    });

    test("clicking a search result opens the Japanese page", async ({ page }) => {
        await page.getByRole("search").getByRole("textbox").fill("全文検索");
        await getMain(page).getByRole("listitem").getByRole("link", { name: "検索のページ" }).click();

        await expect(page).toHaveURL(/\/multilingual\/ja\/search\.html$/);
        await expect(getPageHeading(page)).toHaveText("検索のページ");
    });
});
