import honkit from "../../index";

/**
 * The names that `require("honkit").default` exposes to tools that use HonKit as a library.
 * It records only names and types: the behavior is covered by the build tests.
 */

type Constructor = { new (): { toJS: () => object }; prototype: object };

const functionNames = (value: object) =>
    Object.getOwnPropertyNames(value)
        .filter((key) => typeof (value as Record<string, unknown>)[key] === "function" && key !== "constructor")
        .sort();

const describeModel = (Model: Constructor) => ({
    // The fields of the record, without the methods that it inherits from the base class
    fields: Object.keys(new Model().toJS()).sort(),
    methods: functionNames(Model.prototype),
    staticMethods: functionNames(Model)
});

const describeValue = (value: unknown) => {
    if (typeof value === "function") {
        return "function";
    }
    if (Array.isArray(value)) {
        return value;
    }
    // An Immutable collection
    const collection = value as { toJS?: () => unknown };
    if (typeof collection.toJS === "function") {
        return collection.toJS();
    }
    return functionNames(value as object);
};

describe("exports of honkit", () => {
    it("when honkit is loaded as a library, the exported names match the snapshot", () => {
        expect(Object.keys(honkit).sort()).toMatchSnapshot("names");
    });

    it.each(["Book", "FS", "File", "Summary", "Glossary", "Config", "Page", "PluginDependency"] as const)(
        "when the model %s is exported, its fields and methods match the snapshot",
        (name) => {
            expect(describeModel(honkit[name] as unknown as Constructor)).toMatchSnapshot();
        }
    );

    it.each([
        "Parse",
        "Output",
        "SummaryModifier",
        "ConfigModifier",
        "initBook",
        "createNodeFS",
        "CONFIG_FILES",
        "IGNORE_FILES",
        "DEFAULT_PLUGINS",
        "EXTENSIONS_MARKDOWN",
        "EXTENSIONS_ASCIIDOC"
    ] as const)("when %s is exported, its value matches the snapshot", (name) => {
        expect(describeValue(honkit[name])).toMatchSnapshot();
    });

    it("when the commands are exported, their names and options match the snapshot", () => {
        const commands = honkit.commands.map((command) => ({
            name: command.name,
            options: (command.options ?? []).map((option: { name: string; defaults?: unknown; values?: unknown }) => ({
                name: option.name,
                defaults: option.defaults,
                values: option.values
            }))
        }));
        expect(commands).toMatchSnapshot();
    });
});
