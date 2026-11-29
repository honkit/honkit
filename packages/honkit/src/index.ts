import common from "./common";
import init from "./init";
import fs from "./fs/node";
import output from "./output";
import cli from "./cli";

export default {
    initBook: init,
    createNodeFS: fs,
    Output: output,
    commands: cli,
    ...common,
    Parse: common.Parse
};
