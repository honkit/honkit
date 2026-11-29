import { expect, getMain, test, waitForThemeReady } from "../helpers";

test(
    "on a phone, a table wider than the content stays inside the content and scrolls horizontally",
    { annotation: { type: "issue", description: "https://github.com/honkit/honkit/pull/532" } },
    async ({ page }) => {
        await page.goto("book/last.html");
        await waitForThemeReady(page);
        const table = getMain(page).getByRole("table");
        await table.scrollIntoViewIfNeeded();

        // The table box fits in the content, and its columns are reached by scrolling the table
        const mainBox = await getMain(page).boundingBox();
        const tableBox = await table.boundingBox();
        expect(tableBox?.width).toBeLessThanOrEqual(mainBox?.width ?? 0);
        expect(await table.evaluate((element) => element.scrollWidth > element.clientWidth)).toBe(true);

        await table.hover();
        await page.mouse.wheel(2000, 0);
        await expect.poll(() => table.evaluate((element) => element.scrollLeft)).toBeGreaterThan(0);
        await expect(getMain(page).getByRole("columnheader", { name: "Column F" })).toBeInViewport();
    }
);
