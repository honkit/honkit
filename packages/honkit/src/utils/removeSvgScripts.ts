import type * as cheerio from "cheerio";

const names = (list: string) => new Set(list.trim().split(/\s+/));

/**
 * The elements that stay in an SVG. An element that is not here is removed with its content,
 * so that a new or an unknown way to run a script is not kept.
 */
const SVG_ELEMENTS = names(`
    svg g defs symbol use switch view a title desc style image foreignobject
    path rect circle ellipse line polyline polygon text tspan textpath marker pattern mask clippath
    lineargradient radialgradient stop
    filter feblend fecolormatrix fecomponenttransfer fecomposite feconvolvematrix fediffuselighting
    fedisplacementmap fedistantlight fedropshadow feflood fefunca fefuncb fefuncg fefuncr fegaussianblur
    feimage femerge femergenode femorphology feoffset fepointlight fespecularlighting fespotlight fetile feturbulence
    animate animatemotion animatetransform mpath set
`);
/** Diagram tools write the text of a label as HTML in a <foreignObject> */
const HTML_ELEMENTS = names(`
    div span p br hr b strong i em u s small sub sup code pre blockquote font center
    ul ol li dl dt dd table caption thead tbody tfoot tr td th img h1 h2 h3 h4 h5 h6
`);
const IMAGE_ELEMENTS = names("image feimage img");
const URL_ATTRIBUTES = names("href src");
const URL_SCHEMES = names("http https mailto");

/** "xlink:href" -> "href". The prefix can be any name in XML. */
function getLocalName(name: string): string {
    return name.slice(name.indexOf(":") + 1).toLowerCase();
}

function isSafeUrl(url: string, elementName: string): boolean {
    // A browser ignores control characters in a scheme: "java\nscript:"
    // eslint-disable-next-line no-control-regex
    const trimmed = url.replace(/[\u0000-\u0020]/g, "");
    const scheme = /^([^/?#:]*):/.exec(trimmed)?.[1].toLowerCase();
    if (scheme === undefined || URL_SCHEMES.has(scheme)) {
        return true;
    }
    // A script in an SVG does not run when it is shown as an image
    return IMAGE_ELEMENTS.has(elementName) && /^data:image\//i.test(trimmed);
}

/** The nodes that take the place of a node: itself, its children or nothing */
function clean(node: any): any[] {
    if (node.type === "text") {
        return [node];
    }
    if (node.type === "cdata") {
        // HTML has no CDATA: its text is written as the text of the parent
        return node.children;
    }
    // Comments and processing instructions end in another place in HTML than in XML
    if (!("attribs" in node)) {
        return [];
    }
    const elementName = node.name.toLowerCase();
    if (!SVG_ELEMENTS.has(elementName) && !HTML_ELEMENTS.has(elementName)) {
        return [];
    }
    for (const [name, value] of Object.entries<string>(node.attribs)) {
        const localName = getLocalName(name);
        // <animate attributeName="href" values="javascript:..."> changes the link of its parent
        if (localName === "attributename" && getLocalName(value.trim()) === "href") {
            return [];
        }
        if (localName.startsWith("on") || (URL_ATTRIBUTES.has(localName) && !isSafeUrl(value, elementName))) {
            delete node.attribs[name];
        }
    }
    const children = node.children.flatMap(clean);
    children.forEach((child, index) => {
        // The text of a <style> in HTML is written as it is, so "</style>" in it would close the <style>.
        // A space after "<" makes it text in HTML, and means the same in CSS: "@media (400px < width)"
        if (elementName === "style" && child.type === "text") {
            child.data = child.data.replaceAll("<!--", "").replace(/<(?![\s=])/g, "< ");
        }
        child.parent = node;
        child.prev = children[index - 1] ?? null;
        child.next = children[index + 1] ?? null;
    });
    node.children = children;
    return [node];
}

/**
 * Remove everything that can run a script from an <svg>, before it becomes a part of a page.
 * A browser does not run the scripts of <img src="a.svg">, but it runs the ones of an <svg> in the page.
 *
 * The SVG has to be read as XML (`xmlMode`), and can be written as HTML after this.
 */
export function removeSvgScripts($svg: cheerio.Cheerio<any>) {
    $svg.toArray().forEach(clean);
}
