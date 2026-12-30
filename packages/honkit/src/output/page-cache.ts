import flatCache from "flat-cache";

export const getCache = () => {
    return flatCache.create("honkit-3.6.7");
};

export const clearCache = () => {
    return flatCache.clearCacheById("honkit-3.6.7");
};

/**
 * Write the cache to its file. All builds that use the same HonKit share the file.
 * The pages are already generated, so the build does not fail when the file can not be written:
 * Windows does not open it while another build deletes or writes it (EPERM), and node_modules can be read-only.
 */
export const saveCache = (cache: ReturnType<typeof getCache>, logger) => {
    try {
        cache.save();
    } catch (error) {
        logger.warn.ln(`the page cache is not saved: ${error.message}`);
    }
};
