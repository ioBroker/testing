import { expect } from 'chai';
import { MockDatabase } from './mockDatabase';

describe('MockDatabase', () => {
    it('keeps arrays in published objects', () => {
        const db = new MockDatabase();
        db.publishStateObjects({
            _id: 'test.0.state',
            common: { states: ['off', 'on'] },
            native: { devices: [{ ip: '127.0.0.1' }] },
        });

        const obj = db.getObject('test.0.state')!;
        expect((obj.common as ioBroker.StateCommon).states).to.deep.equal(['off', 'on']);
        expect(obj.native.devices).to.deep.equal([{ ip: '127.0.0.1' }]);
    });
});
