import schema from "./configSchema";
import getSchemaDefaults from "../utils/getSchemaDefaults";
import { fromJS } from "../utils/immutableCompat";

export default fromJS(getSchemaDefaults(schema));
