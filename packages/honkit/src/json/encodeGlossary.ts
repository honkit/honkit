import encodeFile from "./encodeFile";
import encodeGlossaryEntry from "./encodeGlossaryEntry";

/**
 Encode a glossary to JSON

 @param {Glossary}
 @return {Object}
 */

function encodeGlossary(glossary) {
    const file = glossary.getFile();
    const entries = glossary.getEntries();

    return {
        file: encodeFile(file),
        entries: entries.map(encodeGlossaryEntry).toObject()
    };
}

export default encodeGlossary;
