import TemplateEngine from "../../models/templateEngine";
import TemplateBlock from "../../models/templateBlock";
import renderTemplate from "../render";
import postRender from "../postRender";
import { clearCompileCache } from "../compileCache";

const createEngine = (blocks: TemplateBlock[] = []) => TemplateEngine.create({ blocks });
const lower = () => TemplateBlock.create("lower", (blk) => blk.body.toLowerCase());

// Render as a template file: its compiled code is cached
async function renderFile(engine: TemplateEngine, filePath: string, content: string, context = {}) {
    const output = await renderTemplate(engine, filePath, content, context, true);
    return postRender(engine, output);
}

describe("compileCache", () => {
    beforeEach(() => {
        clearCompileCache();
    });

    test("renders a cached template with the context and the blocks of each render", async () => {
        const template = "Hello {{ name }} {% lower %}SAMY{% endlower %}";
        const first = await renderTemplate(createEngine([lower()]), "/layout.html", template, { name: "A" }, true);
        const second = await renderTemplate(createEngine([lower()]), "/layout.html", template, { name: "B" }, true);
        expect(first.getBlocks().size).toBe(1);
        expect(second.getBlocks().size).toBe(1);
        expect(await postRender(createEngine([lower()]), second)).toBe("Hello B samy");
    });

    test("compiles a template again when the file changed", async () => {
        const engine = createEngine();
        expect(await renderFile(engine, "/layout.html", "first {{ name }}", { name: "A" })).toBe("first A");
        expect(await renderFile(engine, "/layout.html", "second {{ name }}", { name: "A" })).toBe("second A");
    });

    test("does not reuse a template compiled with other blocks", async () => {
        const template = "{% lower %}SAMY{% endlower %}";
        expect(await renderFile(createEngine([lower()]), "/layout.html", template)).toBe("samy");
        await expect(renderFile(createEngine(), "/layout.html", template)).rejects.toThrow(/unknown block tag: lower/);
    });

    test("reports a template error as nunjucks does", async () => {
        await expect(renderFile(createEngine(), "/layout.html", "{% unknown %}")).rejects.toThrow(
            /\(\/layout\.html\)[\s\S]*unknown block tag: unknown/
        );
    });
});
