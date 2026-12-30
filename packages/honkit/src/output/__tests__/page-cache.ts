import fs from "fs";
import path from "path";
import flatCache from "flat-cache";
import { createTmpDirWithRealPath } from "../../fs/tmpdir";
import { saveCache } from "../page-cache";

describe("saveCache", () => {
    let dir: string;
    const logger = { warn: { ln: vi.fn() } };
    beforeEach(() => {
        dir = createTmpDirWithRealPath("honkit-page-cache-");
        logger.warn.ln.mockClear();
    });
    afterEach(() => {
        fs.rmSync(dir, { recursive: true, force: true });
    });

    test("writes the cache to its file", () => {
        const cache = flatCache.create("cache", dir);
        cache.setKey("a", 1);
        saveCache(cache, logger);
        expect(flatCache.create("cache", dir).getKey("a")).toBe(1);
        expect(logger.warn.ln).not.toHaveBeenCalled();
    });

    test("when the file can not be written, it warns and does not throw", () => {
        // A directory with the name of the file
        fs.mkdirSync(path.join(dir, "cache"));
        saveCache(flatCache.create("cache", dir), logger);
        expect(logger.warn.ln).toHaveBeenCalledWith(expect.stringContaining("the page cache is not saved"));
    });
});
