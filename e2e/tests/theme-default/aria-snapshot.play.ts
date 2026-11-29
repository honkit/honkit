import { expect, getMain, test, waitForThemeReady } from "../helpers";

/**
 * ARIA snapshots of the built pages.
 *
 * A snapshot records the accessibility tree of the whole page: the toolbar, the table of contents,
 * the page content and the previous/next links. It catches changes of roles, accessible names
 * and visible structure that only appear after the book is built and rendered,
 * such as a change of the templates, the theme scripts or the Markdown output.
 *
 * Update the snapshots with `pnpm run test:e2e --update-snapshots` and review the diff of `*.aria.yml`.
 */
const PAGES = [
    { name: "book-index", path: "book/" },
    { name: "book-chapter1-index", path: "book/chapter1/" },
    { name: "book-chapter1-section1", path: "book/chapter1/section1.html" },
    { name: "book-long", path: "book/long.html" },
    { name: "book-chapter2-section1", path: "book/chapter2/section1.html" },
    { name: "book-last", path: "book/last.html" },
    { name: "book-glossary", path: "book/GLOSSARY.html" },
    { name: "multilingual-index", path: "multilingual/" },
    { name: "multilingual-ja-index", path: "multilingual/ja/" },
    { name: "no-fontsettings-index", path: "no-fontsettings/" }
];

for (const { name, path } of PAGES) {
    test(`the accessibility tree of ${path} matches the snapshot`, async ({ page }) => {
        await page.goto(path);
        // The language index has no theme scripts
        if (!path.endsWith("multilingual/")) {
            await waitForThemeReady(page);
        }

        await expect(page.locator("body")).toMatchAriaSnapshot({ name: `${name}.aria.yml` });
    });
}

test("the accessibility tree of the search results matches the snapshot", async ({ page }) => {
    await page.goto("book/");
    await waitForThemeReady(page);

    await page.getByRole("search").getByRole("textbox").fill("zephyrine");
    await expect(getMain(page).getByRole("listitem")).toHaveCount(1);

    await expect(page.locator("body")).toMatchAriaSnapshot({ name: "search-results.aria.yml" });
});

test("the accessibility tree of the opened font settings menu matches the snapshot", async ({ page }) => {
    await page.goto("book/");
    await waitForThemeReady(page);

    await page.getByRole("link", { name: "Font Settings" }).click();
    await expect(page.getByRole("button", { name: "Night" })).toBeVisible();

    await expect(page.locator("body")).toMatchAriaSnapshot({ name: "font-settings-menu.aria.yml" });
});
