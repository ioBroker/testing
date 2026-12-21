import { expect } from 'chai';
import { extend } from './extend';

describe('extend()', () => {
    it('merges nested objects and keeps everything else', () => {
        const target = { a: 1, nested: { b: 2, c: 3 } };
        expect(extend(target, { nested: { c: 4 } }, { d: null })).to.deep.equal({
            a: 1,
            nested: { b: 2, c: 4 },
            d: null,
        });
    });

    it('returns the modified target', () => {
        const target = {};
        expect(extend(target, { a: 1 })).to.equal(target);
    });

    it('keeps arrays that are not in the target yet', () => {
        expect(extend({}, { list: [1, 2], nested: { list: [[1], { a: [2] }] } })).to.deep.equal({
            list: [1, 2],
            nested: { list: [[1], { a: [2] }] },
        });
    });

    it('merges arrays by index', () => {
        expect(extend({ list: [1, 2, 3] }, { list: [9] })).to.deep.equal({ list: [9, 2, 3] });
    });

    it('replaces values of another type', () => {
        const target = { a: null, b: 'text', c: { d: 1 }, e: [1] };
        expect(extend(target, { a: [1], b: [2], c: [3], e: { f: 4 } })).to.deep.equal({
            a: [1],
            b: [2],
            c: [3],
            e: { f: 4 },
        });
    });

    it('copies objects and arrays of the sources', () => {
        const source = { list: [{ a: 1 }], nested: { b: 2 } };
        const result = extend({}, source);
        result.list[0].a = 9;
        result.nested.b = 9;
        expect(source).to.deep.equal({ list: [{ a: 1 }], nested: { b: 2 } });
    });
});
