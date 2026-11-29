import { reduceSeries } from "../utils/async";

/**
 Output all assets using a generator

 @param {Generator} generator
 @param {Output} output
 @return {Promise<Output>}
 */

function generateAssets(generator, output) {
    const assets = output.getAssets();
    const logger = output.getLogger();

    // Is generator ignoring assets?
    if (!generator.onAsset) {
        return Promise.resolve(output);
    }

    return reduceSeries(
        assets,
        (out, assetFile) => {
            logger.debug.ln(`copy asset "${assetFile}"`);

            return generator.onAsset(out, assetFile);
        },
        output
    );
}

export default generateAssets;
