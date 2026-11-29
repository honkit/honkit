import Immutable from "immutable";
import { slugHeadingText } from "../utils/headingId";

/*
    A definition represents an entry in the glossary
*/

class GlossaryEntry extends Immutable.Record({
    name: String(),
    description: String()
}) {
    getName(): string {
        return this.get("name");
    }

    getDescription(): string {
        return this.get("description");
    }

    /**
     Get identifier for this entry
     */
    getID(): string {
        return GlossaryEntry.nameToID(this.getName());
    }

    /**
     Normalize a glossary entry name into a unique id.
     It is the id that the heading of the entry gets in the glossary page, so that a link to the entry finds it.
     */
    static nameToID(name: string): string {
        return slugHeadingText(name);
    }
}

export default GlossaryEntry;
