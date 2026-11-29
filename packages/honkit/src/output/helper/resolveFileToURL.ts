import LocationUtils from "../../utils/location";
import fileToURL from "./fileToURL";

/**
 * Resolve an absolute path (extracted from a link)
 *
 * @param {Output} output
 * @param {string} filePath
 * @return {string}
 */

// Results per Output instance. An Output is immutable, and the result depends only on
// the output and the path, so it can be reused. The theme resolves every summary entry
// on every page, so without this the same paths are resolved pages × articles times.
// https://github.com/honkit/honkit/issues/245
const cache = new WeakMap<object, Map<string, string>>();

function resolveFileToURL(output, filePath) {
    let cached = cache.get(output);
    if (!cached) {
        cached = new Map();
        cache.set(output, cached);
    }
    const hit = cached.get(filePath);
    if (hit !== undefined) {
        return hit;
    }
    const result = resolveFileToURLUncached(output, filePath);
    cached.set(filePath, result);
    return result;
}

function resolveFileToURLUncached(output, filePath) {
    // Convert /test.png -> test.png
    filePath = LocationUtils.toAbsolute(filePath, "", "");

    const page = output.getPage(filePath);

    // if file is a page, return correct .html url
    if (page) {
        filePath = fileToURL(output, filePath);
    }

    return LocationUtils.normalize(filePath);
}

export default resolveFileToURL;
