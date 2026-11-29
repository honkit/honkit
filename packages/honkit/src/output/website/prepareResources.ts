import Immutable from "immutable";
import Api from "../../api";
import { forEachSeries } from "../../utils/async";

/**
 Prepare plugins resources, add all output corresponding type resources

 @param {Output}
 @return {Promise<Output>}
 */

function prepareResources(output) {
    const plugins = output.getPlugins();
    const options = output.getOptions();
    const type = options.get("prefix");
    let state = output.getState();
    const context = Api.encodeGlobal(output);

    let result = Immutable.Map();

    return forEachSeries(plugins, (plugin) => {
        const pluginResources = plugin.getResources(type);

        return Promise.resolve()
            .then(() => {
                // Apply resources if is a function
                if (typeof pluginResources === "function") {
                    return Promise.resolve().then(pluginResources.bind(context));
                } else {
                    return pluginResources;
                }
            })
            .then((resources) => {
                result = result.set(plugin.getName(), Immutable.Map(resources));
            });
    }).then(() => {
        // Set output resources
        state = state.merge({
            resources: result
        });

        output = output.merge({
            state: state
        });

        return output;
    });
}

export default prepareResources;
