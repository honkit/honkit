/**
 * A plugin for integration tests. It fails in the place that `pluginsConfig["promise-fail"].mode` sets.
 */
function getMode(context) {
    return context.config.get("pluginsConfig.promise-fail.mode");
}

module.exports = {
    hooks: {
        "page:before": function (page) {
            const mode = getMode(this);
            if (mode === "hook-throw") {
                throw new Error("promise-fail: the page:before hook threw");
            }
            if (mode === "hook-reject") {
                return Promise.reject(new Error("promise-fail: the page:before hook rejected"));
            }
            return page;
        }
    },
    blocks: {
        fail: {
            process: function (block) {
                if (getMode(this) === "block-throw") {
                    throw new Error("promise-fail: the block process threw");
                }
                return {
                    body: `<span>${block.body}</span>`,
                    post: () => {
                        if (getMode(this) === "post-reject") {
                            return Promise.reject(new Error("promise-fail: the block post rejected"));
                        }
                    }
                };
            }
        }
    }
};
