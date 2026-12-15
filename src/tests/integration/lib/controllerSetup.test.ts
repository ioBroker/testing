import { expect, use } from 'chai';
import chaiAsPromised from 'chai-as-promised';
import * as fs from 'fs-extra';
import * as os from 'node:os';
import * as path from 'node:path';
import { ControllerSetup, getDefaultControllerVersion } from './controllerSetup';
import { DBConnection } from './dbConnection';
import { createLogger } from './logger';
import * as sinon from 'sinon';
import * as executeCommandModule from '../../../lib/executeCommand';
import { getTestControllerDir, getTestDataDir } from './tools';

use(chaiAsPromised);

describe('ControllerSetup.setupSystemConfig()', () => {
    let tmp: string;
    let adapterDir: string;
    let testDir: string;

    beforeEach(() => {
        tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'testing-ports-'));
        adapterDir = path.join(tmp, 'ioBroker.demo');
        testDir = path.join(tmp, 'test');
        fs.outputJSONSync(path.join(adapterDir, 'package.json'), { name: 'iobroker.demo', version: '0.0.1' });
        fs.outputJSONSync(path.join(adapterDir, 'io-package.json'), { common: { name: 'demo' } });
        fs.outputJSONSync(path.join(getTestDataDir('iobroker', testDir), 'iobroker.json'), {
            objects: { type: 'file', host: '127.0.0.1', port: 9001 },
            states: { type: 'file', host: '127.0.0.1', port: 9000 },
        });
    });

    afterEach(() => {
        fs.removeSync(tmp);
    });

    function systemConfigPorts(): { objects: number; states: number } {
        const config = fs.readJSONSync(path.join(getTestDataDir('iobroker', testDir), 'iobroker.json'));
        return { objects: config.objects.port, states: config.states.port };
    }

    it('moves the DBs to the default test ports when no ports are given', () => {
        const db = new DBConnection('iobroker', testDir, createLogger('error'));
        new ControllerSetup(adapterDir, testDir).setupSystemConfig(db);
        expect(systemConfigPorts()).to.deep.equal({ objects: 19001, states: 19000 });
    });

    it('writes the given ports into the system config', () => {
        const db = new DBConnection('iobroker', testDir, createLogger('error'));
        new ControllerSetup(adapterDir, testDir).setupSystemConfig(db, { ports: { objects: 29001, states: 29000 } });
        expect(systemConfigPorts()).to.deep.equal({ objects: 29001, states: 29000 });
    });

    it('keeps the rest of the system config untouched', () => {
        const db = new DBConnection('iobroker', testDir, createLogger('error'));
        new ControllerSetup(adapterDir, testDir).setupSystemConfig(db, { ports: { objects: 29001, states: 29000 } });
        const config = fs.readJSONSync(path.join(getTestDataDir('iobroker', testDir), 'iobroker.json'));
        expect(config.objects.type).to.equal('file');
        expect(config.states.host).to.equal('127.0.0.1');
    });
});

describe('DBConnection ports', () => {
    it('defaults to the standard test ports', () => {
        const db = new DBConnection('iobroker', path.join(os.tmpdir(), 'unused'), createLogger('error'));
        expect(db.ports).to.deep.equal({ objects: 19001, states: 19000 });
    });

    it('carries the ports it was created with', () => {
        const db = new DBConnection('iobroker', path.join(os.tmpdir(), 'unused'), createLogger('error'), {
            ports: { objects: 29001, states: 29000 },
        });
        expect(db.ports).to.deep.equal({ objects: 29001, states: 29000 });
    });
});

describe('ControllerSetup.disableDiagnosticReporting()', () => {
    function fakeDb(systemConfig: Record<string, any> | null | undefined): {
        db: DBConnection;
        written: Array<{ id: string; obj: any }>;
    } {
        const written: Array<{ id: string; obj: any }> = [];
        const db = {
            getObject: (id: string) => Promise.resolve(id === 'system.config' ? systemConfig : null),
            setObject: (id: string, obj: any) => {
                written.push({ id, obj });
                return Promise.resolve({ id });
            },
        } as unknown as DBConnection;
        return { db, written };
    }

    let tmp: string;
    let setup: ControllerSetup;

    beforeEach(() => {
        tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'testing-diag-'));
        const adapterDir = path.join(tmp, 'ioBroker.demo');
        fs.outputJSONSync(path.join(adapterDir, 'package.json'), { name: 'iobroker.demo', version: '0.0.1' });
        fs.outputJSONSync(path.join(adapterDir, 'io-package.json'), { common: { name: 'demo' } });
        setup = new ControllerSetup(adapterDir, path.join(tmp, 'test'));
    });

    afterEach(() => {
        fs.removeSync(tmp);
    });

    it('sets system.config.common.diag to "none" and keeps the rest of the object', async () => {
        const { db, written } = fakeDb({
            _id: 'system.config',
            type: 'config',
            common: { diag: 'extended', language: 'en' },
        });
        await setup.disableDiagnosticReporting(db);
        expect(written).to.have.length(1);
        expect(written[0].id).to.equal('system.config');
        expect(written[0].obj.common).to.deep.equal({ diag: 'none', language: 'en' });
    });

    it('writes nothing when diagnostic reporting is already off', async () => {
        const { db, written } = fakeDb({ _id: 'system.config', type: 'config', common: { diag: 'none' } });
        await setup.disableDiagnosticReporting(db);
        expect(written).to.have.length(0);
    });

    it('writes nothing when there is no system.config object', async () => {
        const { db, written } = fakeDb(null);
        await setup.disableDiagnosticReporting(db);
        expect(written).to.have.length(0);
    });

    it('does not throw when the system config cannot be read', async () => {
        const written: Array<{ id: string; obj: any }> = [];
        const db = {
            getObject: () => Promise.reject(new Error('Connection is closed.')),
            setObject: (id: string, obj: any) => {
                written.push({ id, obj });
                return Promise.resolve({ id });
            },
        } as unknown as DBConnection;
        await setup.disableDiagnosticReporting(db);
        expect(written).to.have.length(0);
    });
});

describe('getDefaultControllerVersion()', () => {
    it('installs the dev build of JS-Controller on Node.js versions it supports', () => {
        expect(getDefaultControllerVersion('22.22.2')).to.equal('dev');
        expect(getDefaultControllerVersion('22.23.0')).to.equal('dev');
        expect(getDefaultControllerVersion('24.0.0')).to.equal('dev');
        expect(getDefaultControllerVersion('26.1.0')).to.equal('dev');
    });

    it('installs js-controller 7.2.5 on Node.js 22 below 22.22.2, which js-controller 8 does not support', () => {
        expect(getDefaultControllerVersion('22.0.0')).to.equal('7.2.5');
        expect(getDefaultControllerVersion('22.19.0')).to.equal('7.2.5');
        expect(getDefaultControllerVersion('22.22.1')).to.equal('7.2.5');
    });

    it('installs js-controller 7.2.2 on Node.js 18 and 20', () => {
        expect(getDefaultControllerVersion('18.20.8')).to.equal('7.2.2');
        expect(getDefaultControllerVersion('20.19.5')).to.equal('7.2.2');
    });

    it('accepts a leading v', () => {
        expect(getDefaultControllerVersion('v22.21.0')).to.equal('7.2.5');
        expect(getDefaultControllerVersion('v24.11.1')).to.equal('dev');
    });
});

describe('ControllerSetup.createTestDirPackageJson()', () => {
    let tmp: string;
    let adapterDir: string;
    let testDir: string;

    beforeEach(() => {
        tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'testing-pkg-'));
        adapterDir = path.join(tmp, 'ioBroker.demo');
        testDir = path.join(tmp, 'test');
        fs.outputJSONSync(path.join(adapterDir, 'package.json'), { name: 'iobroker.demo', version: '0.0.1' });
        fs.outputJSONSync(path.join(adapterDir, 'io-package.json'), { common: { name: 'demo' } });
    });

    afterEach(() => {
        fs.removeSync(tmp);
    });

    it('installs the requested JS-Controller version and tsx', () => {
        const packageJson = new ControllerSetup(adapterDir, testDir).createTestDirPackageJson('7.2.2');
        expect(packageJson.dependencies).to.deep.equal({
            'iobroker.js-controller': '7.2.2',
            tsx: '^4.20.0',
        });
    });

    it('does not need npm overrides', () => {
        const packageJson = new ControllerSetup(adapterDir, testDir).createTestDirPackageJson('dev');
        expect(packageJson).not.to.have.property('overrides');
    });

    it('allows the install scripts of js-controller and esbuild', () => {
        const packageJson = new ControllerSetup(adapterDir, testDir).createTestDirPackageJson('dev');
        expect(packageJson.allowScripts).to.deep.equal({
            'iobroker.js-controller': true,
            esbuild: true,
        });
    });
});

describe('ControllerSetup.needsSetupFirst()', () => {
    let tmp: string;
    let adapterDir: string;
    let testDir: string;

    beforeEach(() => {
        tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'testing-setup-'));
        adapterDir = path.join(tmp, 'ioBroker.demo');
        testDir = path.join(tmp, 'test');
        fs.outputJSONSync(path.join(adapterDir, 'package.json'), { name: 'iobroker.demo', version: '0.0.1' });
        fs.outputJSONSync(path.join(adapterDir, 'io-package.json'), { common: { name: 'demo' } });
    });

    afterEach(() => {
        fs.removeSync(tmp);
    });

    it('runs setup first for an installation that existed already, to clean it', async () => {
        fs.outputJSONSync(path.join(getTestDataDir('iobroker', testDir), 'iobroker.json'), {});
        expect(await new ControllerSetup(adapterDir, testDir).needsSetupFirst(true)).to.equal(true);
    });

    it('runs setup first for a new installation without a config, as of js-controller 8 (no install script)', async () => {
        expect(await new ControllerSetup(adapterDir, testDir).needsSetupFirst(false)).to.equal(true);
    });

    it('does not run it again when the install script of an older js-controller created the config', async () => {
        fs.outputJSONSync(path.join(getTestDataDir('iobroker', testDir), 'iobroker.json'), {});
        expect(await new ControllerSetup(adapterDir, testDir).needsSetupFirst(false)).to.equal(false);
    });
});

describe('ControllerSetup.prepareTestDir()', () => {
    let tmp: string;
    let adapterDir: string;
    let testDir: string;
    let executeCommand: sinon.SinonStub;

    beforeEach(() => {
        tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'testing-install-'));
        adapterDir = path.join(tmp, 'ioBroker.demo');
        testDir = path.join(tmp, 'test');
        fs.outputJSONSync(path.join(adapterDir, 'package.json'), { name: 'iobroker.demo', version: '0.0.1' });
        fs.outputJSONSync(path.join(adapterDir, 'io-package.json'), { common: { name: 'demo' } });
        executeCommand = sinon.stub(executeCommandModule, 'executeCommand');
    });

    afterEach(() => {
        sinon.restore();
        fs.removeSync(tmp);
    });

    it('fails with the exit code and the stderr of npm when npm i fails', async () => {
        executeCommand.resolves({
            exitCode: 1,
            stderr: 'npm error code ETARGET\nnpm error notarget No matching version found for iobroker.js-controller@9.9.9.\n',
        });
        await expect(new ControllerSetup(adapterDir, testDir).prepareTestDir('9.9.9')).to.be.rejectedWith(
            /Installing JS-Controller "9\.9\.9" \(npm i --omit=dev in .+\) failed \(exit code 1\)!\nstderr:\nnpm error code ETARGET\nnpm error notarget No matching version/,
        );
        sinon.assert.calledOnce(executeCommand);
    });

    it('fails when npm i exits with code 0 but did not install JS-Controller', async () => {
        executeCommand.resolves({ exitCode: 0, stderr: 'npm warn some warning\n' });
        await expect(new ControllerSetup(adapterDir, testDir).prepareTestDir('7.2.2')).to.be.rejectedWith(
            /failed \(exit code 0, but .+iobroker\.js-controller does not exist\)!\nstderr:\nnpm warn some warning/,
        );
    });

    it('runs setup first after npm i installed JS-Controller', async () => {
        executeCommand.callsFake((command: string) => {
            if (command === 'npm') {
                fs.ensureDirSync(getTestControllerDir('iobroker', testDir));
            }
            return Promise.resolve({ exitCode: 0, stderr: '' });
        });
        await new ControllerSetup(adapterDir, testDir).prepareTestDir('7.2.2');
        expect(executeCommand.getCalls().map(call => call.args[1])).to.deep.equal([
            ['i', '--omit=dev'],
            ['iobroker.js', 'stop'],
            ['iobroker.js', 'setup', 'first', '--console'],
        ]);
    });
});
