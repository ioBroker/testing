import { expect, use } from 'chai';
import chaiAsPromised from 'chai-as-promised';
import * as fs from 'fs-extra';
import * as os from 'node:os';
import * as path from 'node:path';
import * as sinon from 'sinon';
import * as executeCommandModule from '../../../lib/executeCommand';
import { AdapterSetup } from './adapterSetup';
import type { DBConnection } from './dbConnection';
import { getTestAdapterDir } from './tools';

use(chaiAsPromised);

describe('AdapterSetup.installAdapterInTestDir()', () => {
    const tarballName = 'iobroker.demo-0.0.1.tgz';
    let tmp: string;
    let adapterDir: string;
    let testDir: string;
    let executeCommand: sinon.SinonStub;
    let npmInstall: (testAdapterDir: string) => executeCommandModule.ExecuteCommandResult;
    let warn: sinon.SinonStub;

    beforeEach(() => {
        tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'testing-adapter-install-'));
        adapterDir = path.join(tmp, 'ioBroker.demo');
        testDir = path.join(tmp, 'test');
        fs.outputJSONSync(path.join(adapterDir, 'package.json'), { name: 'iobroker.demo', version: '0.0.1' });
        fs.outputJSONSync(path.join(adapterDir, 'io-package.json'), { common: { name: 'demo' } });
        fs.outputJSONSync(path.join(testDir, 'package.json'), { dependencies: {} });
        npmInstall = () => ({ exitCode: 0, stderr: '' });

        warn = sinon.stub(console, 'warn');
        executeCommand = sinon.stub(executeCommandModule, 'executeCommand').callsFake((_cmd, args) => {
            switch (args[0]) {
                case 'pack':
                    // npm pack writes the tarball into the current directory, the adapter directory in a real test run
                    fs.outputFileSync(path.join(adapterDir, tarballName), '');
                    return Promise.resolve({ exitCode: 0, stdout: `${tarballName}\n`, stderr: '' });
                case 'uninstall':
                    return Promise.resolve({ exitCode: 0, stderr: '' });
                case 'i':
                    return Promise.resolve(npmInstall(getTestAdapterDir(adapterDir, testDir)));
                default:
                    return Promise.reject(new Error(`unexpected command ${args.join(' ')}`));
            }
        });
    });

    afterEach(() => {
        sinon.restore();
        fs.removeSync(tmp);
    });

    it('fails with the exit code and the stderr of npm when npm i fails', async () => {
        npmInstall = () => ({
            exitCode: 1,
            stderr: 'npm error code EBADENGINE\nnpm error engine Unsupported engine\n',
        });
        await expect(new AdapterSetup(adapterDir, testDir).installAdapterInTestDir()).to.be.rejectedWith(
            /Installing the adapter iobroker\.demo \(npm i --omit=dev in .+\) failed \(exit code 1\)!\nstderr:\nnpm error code EBADENGINE/,
        );
    });

    it('fails when npm i exits with code 0 but did not install the adapter', async () => {
        await expect(new AdapterSetup(adapterDir, testDir).installAdapterInTestDir()).to.be.rejectedWith(
            /failed \(exit code 0, but .+iobroker\.demo does not exist\)!/,
        );
    });

    it('succeeds when npm i installed the adapter', async () => {
        npmInstall = testAdapterDir => {
            fs.ensureDirSync(testAdapterDir);
            return { exitCode: 0, stderr: 'npm warn deprecated something\n' };
        };
        await new AdapterSetup(adapterDir, testDir).installAdapterInTestDir();
        expect(fs.readJSONSync(path.join(testDir, 'package.json')).dependencies).to.deep.equal({
            'iobroker.demo': `file:./${tarballName}`,
        });
        sinon.assert.notCalled(warn);
    });

    it('only warns when removing the adapter from package-lock.json fails', async () => {
        executeCommand
            .withArgs(
                'npm',
                sinon.match(args => args[0] === 'uninstall'),
            )
            .resolves({
                exitCode: 1,
                stderr: 'npm error something\n',
            });
        npmInstall = testAdapterDir => {
            fs.ensureDirSync(testAdapterDir);
            return { exitCode: 0, stderr: '' };
        };
        await new AdapterSetup(adapterDir, testDir).installAdapterInTestDir();
        sinon.assert.calledOnce(warn);
        expect(warn.firstCall.args[0]).to.match(
            /Removing iobroker\.demo from package-lock\.json .+ failed \(exit code 1\)!\nstderr:\nnpm error something/,
        );
    });
});

describe('AdapterSetup.deleteOldInstances()', () => {
    let tmp: string;
    let adapterDir: string;

    beforeEach(() => {
        tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'testing-adapter-instances-'));
        adapterDir = path.join(tmp, 'ioBroker.demo');
        fs.outputJSONSync(path.join(adapterDir, 'package.json'), { name: 'iobroker.demo', version: '0.0.1' });
        fs.outputJSONSync(path.join(adapterDir, 'io-package.json'), { common: { name: 'demo' } });
    });

    afterEach(() => {
        fs.removeSync(tmp);
    });

    /**
     * The databases of a test directory, as far as `deleteOldInstances` uses them
     *
     * @param objects IDs of the objects
     * @param states IDs of the states
     */
    function fakeDb(
        objects: string[],
        states: string[],
    ): { db: DBConnection; objects: Set<string>; states: Set<string> } {
        const objectIds = new Set(objects);
        const stateIds = new Set(states);
        const db = {
            getObjectIDs: () => Promise.resolve([...objectIds]),
            getStateIDs: () => Promise.resolve([...stateIds]),
            delObject: (id: string) => Promise.resolve(void objectIds.delete(id)),
            delState: (id: string) => Promise.resolve(void stateIds.delete(id)),
        } as unknown as DBConnection;
        return { db, objects: objectIds, states: stateIds };
    }

    it('removes the adapter object, so the next instance is built from the current io-package.json', async () => {
        const { db, objects } = fakeDb(['system.adapter.demo', 'system.adapter.demo.0'], []);
        await new AdapterSetup(adapterDir, path.join(tmp, 'test')).deleteOldInstances(db);
        expect([...objects]).to.deep.equal([]);
    });

    it('removes the instances with their objects and states, and nothing of other adapters', async () => {
        const { db, objects, states } = fakeDb(
            [
                'system.adapter.demo.0',
                'system.adapter.demo.1',
                'demo',
                'demo.admin',
                'demo.0.info.connection',
                'system.adapter.demo2',
                'system.adapter.demo2.0',
                'system.adapter.admin.0',
                'demo2.0.info.connection',
                'system.config',
            ],
            ['system.adapter.demo.0.alive', 'demo.0.info.connection', 'system.adapter.demo2.0.alive'],
        );
        await new AdapterSetup(adapterDir, path.join(tmp, 'test')).deleteOldInstances(db);
        expect([...objects]).to.deep.equal([
            'system.adapter.demo2',
            'system.adapter.demo2.0',
            'system.adapter.admin.0',
            'demo2.0.info.connection',
            'system.config',
        ]);
        expect([...states]).to.deep.equal(['system.adapter.demo2.0.alive']);
    });
});
