import Logger from "../utils/logger";

const logOptions = {
    name: "log",
    description: "Minimum log level to display",
    values: Logger.LEVELS.keySeq()
        .map((s) => {
            return s.toLowerCase();
        })
        .toJS(),
    defaults: "info"
};

const formatOption = {
    name: "format",
    description: "Format to build to",
    values: ["website", "json", "ebook"],
    defaults: "website"
};

const timingOption = {
    name: "timing",
    description: "Print timing debug information",
    defaults: false
};

const reloadOption = {
    name: "reload",
    description: "Prune cache. Remove file cache",
    defaults: false
};

const profileOption = {
    name: "profile",
    description: "Print where the build spends time: phases, plugin hooks, theme helpers and pages",
    defaults: false
};

const profileOutputOption = {
    name: "profile-output",
    valueName: "file",
    description: "Write the --profile result as JSON to the file (implies --profile)"
};

export default {
    log: logOptions,
    format: formatOption,
    timing: timingOption,
    reload: reloadOption,
    profile: profileOption,
    profileOutput: profileOutputOption
};
