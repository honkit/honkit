import { loadHtml } from '@honkit/html';
import path from "path";
import fs from "fs";
import { createTmpDirWithRealPath } from "../../../fs/tmpdir";

import inlineSvg from "../inlineSvg";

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

    test("should ignore img tags without a src attribute", async () => {
        const $ = loadHtml('<img alt="placeholder" />');
        await inlineSvg(dir, "index.html", $);
        expect($("img").attr("src")).toBe(undefined);
    });
});
