import schema from "./configSchema";
import Immutable from "immutable";
import getSchemaDefaults from "../utils/getSchemaDefaults";

export default Immutable.fromJS(getSchemaDefaults(schema));
