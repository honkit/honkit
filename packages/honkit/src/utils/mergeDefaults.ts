import { fromJS, mergeDeep } from "./immutableCompat";

/**
 * Merge
 * @param  {Object|Map} obj
 * @param  {Object|Map} src
 * @return {Object}
 */

function mergeDefaults(obj, src) {
    const objValue = fromJS(obj);
    const srcValue = fromJS(src);

    return mergeDeep(srcValue, objValue).toJS();
}

export default mergeDefaults;
