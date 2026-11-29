import Page from "../../../models/page";
import modifyHTML from "../modifyHTML";

async function write(html: string): Promise<string> {
    const page = await modifyHTML(new Page({ content: html }), []);
    return page.getContent();
}

describe("modifyHTML", () => {
    // https://github.com/honkit/honkit/issues/417
    it("writes an element without content, such as <br>, without a closing tag", async () => {
        // "</br>" is read by browsers as one more line break
        const html = '<p>first<br>second<img src="image.png" alt="">third<input value="x">fourth</p><hr>';
        expect(await write(html)).toBe(html);
    });

    it.each(["script", "style"])("writes the text of <%s> as it is", async (tag) => {
        const html = `<${tag}>if (a < b && c > d) { e = "&#xA9; &amp;"; }</${tag}>`;
        expect(await write(html)).toBe(html);
    });

    it("keeps escaped text of <noscript> as text", async () => {
        // The parser reads the content of <noscript> as HTML, so "&lt;Enter&gt;" must not be written as an element
        const html = '<noscript>Press &lt;Enter&gt; &amp; <b>go &lt;now&gt;</b><br><a href="a.html?x=1&amp;y=2">next</a></noscript>';
        expect(await write(html)).toBe(html);
    });

    it("keeps escaped text of <iframe> as text", async () => {
        // "</iframe>" as it is would close the iframe
        const html = '<iframe src="video.html">Fallback: &lt;/iframe&gt; closes the embed.</iframe>';
        expect(await write(html)).toBe(html);
    });

    it("writes characters outside of ASCII as they are", async () => {
        const html = '<p title="日本語 ©">日本語 © 🎉 &amp; &lt;tag&gt; &nbsp;</p>';
        expect(await write(html)).toBe(html);
    });

    it("keeps an attribute with an empty value", async () => {
        const html = '<input type="checkbox" disabled="" checked=""><img src="a.png" alt="">';
        expect(await write(html)).toBe(html);
    });

    it("keeps the names of SVG elements and attributes", async () => {
        const html = '<svg viewBox="0 0 10 10"><linearGradient id="g"/><path d="M0 0"/></svg>';
        expect(await write(html)).toBe(html);
    });
});
