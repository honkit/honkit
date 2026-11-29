import fs from "fs";
import path from "path";
import Parse from "../parse";
import Output from "../output";
import timing from "../utils/timing";
import { enableProfile, formatProfileReport, getProfileReport, profileAsync } from "../utils/profile";
import options from "./options";
import getBook from "./getBook";
import getOutputFolder from "./getOutputFolder";
import { clearCache } from "../output/page-cache";

export default {
    name: "build [book] [output]",
    description: "build a book",
    options: [options.log, options.format, options.timing, options.reload, options.profile, options.profileOutput],
    exec: function (args, kwargs) {
        const profileOutput: string | undefined = kwargs.profileOutput;
        const isProfiling = Boolean(kwargs.profile || profileOutput);
        if (isProfiling) {
            enableProfile();
        }
        const book = getBook(args, kwargs);
        const outputFolder = getOutputFolder(args);
        const Generator = Output.getGenerator(kwargs.format);
        if (kwargs.reload) {
            book.getLogger().info.ok(`Clear cache`);
            clearCache();
        }
        return profileAsync("phase", "parse.book", () => Parse.parseBook(book))
            .then((resultBook) => {
                return Output.generate(Generator, resultBook, {
                    root: outputFolder
                });
            })
            .then((output) => {
                if (isProfiling) {
                    const report = getProfileReport();
                    // Print even when --log hides info messages
                    process.stdout.write(`\n${formatProfileReport(report)}\n`);
                    if (profileOutput) {
                        const outputPath = path.resolve(profileOutput);
                        fs.mkdirSync(path.dirname(outputPath), { recursive: true });
                        fs.writeFileSync(outputPath, `${JSON.stringify(report, null, 2)}\n`);
                        book.getLogger().info.ok(`profile written to "${outputPath}"`);
                    }
                }
                return output;
            })
            .finally(() => {
                if (kwargs.timing) timing.dump(book.getLogger());
            });
    }
};
