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
export declare function extend(target: Record<string, any>, ...sources: Record<string, any>[]): Record<string, any>;
