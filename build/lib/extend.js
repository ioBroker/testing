"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.extend = extend;
/**
 * Deeply merges the given sources into the target and returns it.
 *
 * Like in the JS-Controller, arrays are merged by index and stay arrays. If the types do not match
 * (e.g. the target has an object and the source an array), the value of the source wins.
 * Objects and arrays of the sources are copied, so later changes to the target do not affect them.
 *
 * @param target The object to merge the sources into. It is modified.
 * @param sources The objects to merge into the target
 */
function extend(target, ...sources) {
    for (const source of sources) {
        for (const [prop, val] of Object.entries(source)) {
            if (typeof val !== 'object' || val === null) {
                target[prop] = val;
                continue;
            }
            const existing = target[prop];
            const canMerge = typeof existing === 'object' && existing !== null && Array.isArray(existing) === Array.isArray(val);
            target[prop] = extend(canMerge ? existing : Array.isArray(val) ? [] : {}, val);
        }
    }
    return target;
}
