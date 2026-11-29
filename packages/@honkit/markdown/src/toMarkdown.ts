import escape from "markdown-escape";

// Return N time a string
function ns(s: string, n: number) {
    return Array(n + 1).join(s);
}

/*
 * This module provides markup rules for gitbook-html
 * These rules are being used to generate SUMMARY/GLOSSARY/LANGS
 */
export default {
    onText: function (text) {
        return escape(text);
    },

    onTitleStart: function (level) {
        return `${ns("#", level)} `;
    },
    onTitleEnd: function (level) {
        return this.onBL();
    },

    onParagraphStart: function () {
        return this.onSection();
    },
    onParagraphEnd: function () {
        return this.onSection();
    },

    onLinkStart: function () {
        return "[";
    },
    onLinkEnd: function (href) {
        // CommonMark reads a destination with a space only in angle brackets
        const destination = /\s/.test(href) && !/[<>]/.test(href) ? `<${href}>` : href;
        return `](${destination})`;
    },

    onListStart: function (level) {
        return "";
    },
    onListEnd: function () {
        return "";
    },

    onListItemStart: function (level) {
        return `${ns(" ", level * 4)}* `;
    },
    onListItemEnd: function () {
        return "";
    },

    onHR: function () {
        return "-----";
    }
};
