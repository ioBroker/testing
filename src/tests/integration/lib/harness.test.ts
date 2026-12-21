import { expect, use } from 'chai';
import chaiAsPromised from 'chai-as-promised';
import * as fs from 'fs-extra';
import childProcess from 'node:child_process';
import { EventEmitter } from 'node:events';
import * as os from 'node:os';
import * as path from 'node:path';
import * as sinon from 'sinon';
import type { DBConnection } from './dbConnection';
import { parseAdapterLogLine, TestHarness } from './harness';

use(chaiAsPromised);

const secret = 'Zgfr56gFe87jJOM';

/** The reference implementation from the JS-Controller */
function encrypt(key: string, value: string): string {
    let result = '';
    for (let i = 0; i < value.length; ++i) {
        result += String.fromCharCode(key[i % key.length].charCodeAt(0) ^ value.charCodeAt(i));
    }
    return result;
}

/** A minimal stand-in for the DBConnection that serves objects from a Map */
class MockDBConnection extends EventEmitter {
    public readonly objects = new Map<string, any>();

    public getObject = (id: string): Promise<any> => Promise.resolve(this.objects.get(id));

    public setObject = (id: string, obj: any): Promise<any> => {
        this.objects.set(id, obj);
        return Promise.resolve({ id });
    };

    public readonly states = new Map<string, any>();
    public setState = (id: string, state: any): Promise<string> => {
        this.states.set(id, state);
        return Promise.resolve(id);
    };

    public systemConfig: any = { system: {} };
    public getSystemConfig = (): any => this.systemConfig;
}

describe('TestHarness', () => {
    let testDir: string;
    let dbConnection: MockDBConnection;
    let harness: TestHarness;

    beforeEach(async () => {
        testDir = await fs.mkdtemp(path.join(os.tmpdir(), 'harness-test-'));
        await fs.writeJson(path.join(testDir, 'package.json'), { name: 'iobroker.test-adapter' });
        await fs.writeJson(path.join(testDir, 'io-package.json'), {
            common: { name: 'test-adapter', main: 'main.js' },
        });

        dbConnection = new MockDBConnection();
        dbConnection.objects.set('system.config', { type: 'config', native: { secret } });
        dbConnection.objects.set('system.adapter.test-adapter.0', {
            type: 'instance',
            common: { name: 'test-adapter', enabled: false },
            native: {},
            encryptedNative: ['password', 'token'],
        });

        harness = new TestHarness(testDir, testDir, dbConnection as unknown as DBConnection);
    });

    afterEach(async () => {
        await fs.remove(testDir);
    });

    describe('startAdapter()', () => {
        let spawn: sinon.SinonStub;
        let installedAdapterDir: string;

        beforeEach(async () => {
            const adapterDir = path.join(testDir, 'source');
            const runtimeDir = path.join(testDir, 'runtime');
            installedAdapterDir = path.join(runtimeDir, 'node_modules', 'iobroker.test-adapter');
            await fs.copy(path.join(testDir, 'package.json'), path.join(adapterDir, 'package.json'));
            await fs.copy(path.join(testDir, 'io-package.json'), path.join(adapterDir, 'io-package.json'));
            await fs.copy(adapterDir, installedAdapterDir);
            harness = new TestHarness(adapterDir, runtimeDir, dbConnection as unknown as DBConnection);

            // No real process or controller is needed to verify the startup contract.
            const process = Object.assign(new EventEmitter(), {
                stdout: new EventEmitter(),
                stderr: new EventEmitter(),
            });
            spawn = sinon.stub(childProcess, 'spawn').returns(process as unknown as childProcess.ChildProcess);
        });

        afterEach(() => {
            spawn?.restore();
        });

        it('starts an installed TypeScript entry with tsx and the installed adapter working directory', async () => {
            const main = path.join('src', 'main.ts');
            await fs.writeJson(path.join(installedAdapterDir, 'io-package.json'), {
                common: { name: 'test-adapter', main },
            });
            await fs.outputFile(path.join(installedAdapterDir, main), 'export {};');

            await harness.startAdapter();

            sinon.assert.calledOnce(spawn);
            expect(spawn.firstCall.args[0]).to.equal(process.platform === 'win32' ? 'node.exe' : 'node');
            expect(spawn.firstCall.args[1]).to.deep.equal(['--import', 'tsx', main, '--console']);
            expect(spawn.firstCall.args[2].cwd).to.equal(installedAdapterDir);
        });

        it('keeps JavaScript startup arguments unchanged without a TypeScript loader', async () => {
            await fs.outputFile(path.join(installedAdapterDir, 'main.js'), 'module.exports = {};');

            await harness.startAdapter();

            sinon.assert.calledOnce(spawn);
            expect(spawn.firstCall.args[0]).to.equal(process.platform === 'win32' ? 'node.exe' : 'node');
            expect(spawn.firstCall.args[1]).to.deep.equal(['main.js', '--console']);
            expect(spawn.firstCall.args[2].cwd).to.equal(installedAdapterDir);
        });
    });

    describe('stopAdapter()', () => {
        let spawn: sinon.SinonStub;
        let adapterProcess: EventEmitter & { kill: sinon.SinonStub };
        let savedHostname: string | undefined;

        beforeEach(async () => {
            const adapterDir = path.join(testDir, 'source');
            const runtimeDir = path.join(testDir, 'runtime');
            const installedAdapterDir = path.join(runtimeDir, 'node_modules', 'iobroker.test-adapter');
            await fs.copy(path.join(testDir, 'package.json'), path.join(adapterDir, 'package.json'));
            await fs.copy(path.join(testDir, 'io-package.json'), path.join(adapterDir, 'io-package.json'));
            await fs.copy(adapterDir, installedAdapterDir);
            await fs.outputFile(path.join(installedAdapterDir, 'main.js'), 'module.exports = {};');
            harness = new TestHarness(adapterDir, runtimeDir, dbConnection as unknown as DBConnection);

            adapterProcess = Object.assign(new EventEmitter(), {
                stdout: new EventEmitter(),
                stderr: new EventEmitter(),
                kill: sinon.stub(),
            });
            spawn = sinon.stub(childProcess, 'spawn').returns(adapterProcess as unknown as childProcess.ChildProcess);

            savedHostname = process.env.IOB_HOSTNAME;
            delete process.env.IOB_HOSTNAME;
        });

        afterEach(() => {
            spawn?.restore();
            if (savedHostname === undefined) {
                delete process.env.IOB_HOSTNAME;
            } else {
                process.env.IOB_HOSTNAME = savedHostname;
            }
        });

        /** Stops the adapter and returns the sigKill state the harness wrote */
        async function stop(): Promise<any> {
            const stopped = harness.stopAdapter();
            // let the harness write the sigKill state, then the adapter exits
            await new Promise(resolve => setImmediate(resolve));
            adapterProcess.emit('exit', 11, null);
            await stopped;
            return dbConnection.states.get('system.adapter.test-adapter.0.sigKill');
        }

        it('sends the sigKill from the host name of the OS, so the adapter accepts it', async () => {
            await harness.startAdapter();
            const sigKill = await stop();
            expect(sigKill).to.deep.equal({ val: -1, from: `system.host.${os.hostname()}` });
            expect(harness.didAdapterStop()).to.be.true;
        });

        it('uses system.hostname of the system config like the JS-Controller', async () => {
            dbConnection.systemConfig = { system: { hostname: 'configured-host' } };
            await harness.startAdapter();
            const sigKill = await stop();
            expect(sigKill.from).to.equal('system.host.configured-host');
        });

        it('prefers IOB_HOSTNAME passed to the adapter process', async () => {
            dbConnection.systemConfig = { system: { hostname: 'configured-host' } };
            await harness.startAdapter({ IOB_HOSTNAME: 'env-host' });
            const sigKill = await stop();
            expect(sigKill.from).to.equal('system.host.env-host');
        });

        it('falls back to the host name of the OS when the system config cannot be read', async () => {
            dbConnection.getSystemConfig = () => {
                throw new Error('ENOENT');
            };
            await harness.startAdapter();
            const sigKill = await stop();
            expect(sigKill.from).to.equal(`system.host.${os.hostname()}`);
        });
    });

    describe('encryptValue() / decryptValue()', () => {
        it('encrypts a value with the secret from system.config', async () => {
            expect(await harness.encryptValue('s3cret!')).to.equal(encrypt(secret, 's3cret!'));
        });

        it('decrypting an encrypted value returns the original one', async () => {
            const encrypted = await harness.encryptValue('äöü 123 !"§');
            expect(encrypted).to.not.equal('äöü 123 !"§');
            expect(await harness.decryptValue(encrypted)).to.equal('äöü 123 !"§');
        });

        it('handles empty strings', async () => {
            expect(await harness.encryptValue('')).to.equal('');
        });

        it('only reads the system.config object once', async () => {
            await harness.encryptValue('foo');
            dbConnection.objects.delete('system.config');
            expect(await harness.decryptValue(await harness.encryptValue('foo'))).to.equal('foo');
        });

        it('throws if the system secret cannot be read', async () => {
            dbConnection.objects.set('system.config', { type: 'config', native: {} });
            await expect(harness.encryptValue('foo')).to.be.rejectedWith('system.config');
        });
    });

    describe('changeAdapterConfig()', () => {
        it('encrypts the native properties listed in encryptedNative', async () => {
            await harness.changeAdapterConfig('test-adapter', {
                native: { password: 'p4ssword', token: 'abc', user: 'admin' },
            });

            const obj = dbConnection.objects.get('system.adapter.test-adapter.0');
            expect(obj.native.password).to.equal(encrypt(secret, 'p4ssword'));
            expect(obj.native.token).to.equal(encrypt(secret, 'abc'));
            // Everything else is stored as-is
            expect(obj.native.user).to.equal('admin');
        });

        it('does not modify the passed changes', async () => {
            const changes = { native: { password: 'p4ssword' } };
            await harness.changeAdapterConfig('test-adapter', changes);
            expect(changes.native.password).to.equal('p4ssword');
        });

        it('leaves properties untouched that are not part of the changes', async () => {
            await harness.changeAdapterConfig('test-adapter', { common: { enabled: true } });

            const obj = dbConnection.objects.get('system.adapter.test-adapter.0');
            expect(obj.common.enabled).to.equal(true);
            expect(obj.native).to.deep.equal({});
        });

        it('does not encrypt non-string values', async () => {
            await harness.changeAdapterConfig('test-adapter', { native: { password: 42, token: null } });

            const obj = dbConnection.objects.get('system.adapter.test-adapter.0');
            expect(obj.native.password).to.equal(42);
            expect(obj.native.token).to.equal(null);
        });

        it('keeps arrays that are not in the config yet', async () => {
            await harness.changeAdapterConfig('test-adapter', { native: { devices: [{ ip: '127.0.0.1' }] } });

            const obj = dbConnection.objects.get('system.adapter.test-adapter.0');
            expect(obj.native.devices).to.deep.equal([{ ip: '127.0.0.1' }]);
        });

        it('works for instances without encryptedNative', async () => {
            dbConnection.objects.set('system.adapter.other.0', {
                type: 'instance',
                common: { name: 'other' },
                native: {},
            });
            await harness.changeAdapterConfig('other', { native: { password: 'p4ssword' } });

            expect(dbConnection.objects.get('system.adapter.other.0').native.password).to.equal('p4ssword');
        });
    });

    describe('getAdapterConfig()', () => {
        it('decrypts the native properties listed in encryptedNative', async () => {
            await harness.changeAdapterConfig('test-adapter', {
                native: { password: 'p4ssword', user: 'admin' },
            });

            const obj = await harness.getAdapterConfig('test-adapter');
            expect(obj!.native.password).to.equal('p4ssword');
            expect(obj!.native.user).to.equal('admin');
            // The stored object is not modified
            expect(dbConnection.objects.get('system.adapter.test-adapter.0').native.password).to.equal(
                encrypt(secret, 'p4ssword'),
            );
        });

        it('defaults to the adapter under test', async () => {
            await harness.changeAdapterConfig('test-adapter', { native: { password: 'p4ssword' } });
            expect((await harness.getAdapterConfig())!.native.password).to.equal('p4ssword');
        });

        it('returns null for a non-existing instance', async () => {
            expect(await harness.getAdapterConfig('does-not-exist')).to.be.null;
        });
    });

    describe('log capture', () => {
        let forwarded: string;

        /**
         * Feeds the given output to the harness as if the adapter had printed it.
         * While doing so, the output stream is stubbed, so the test report stays readable.
         */
        function output(chunk: string, stream: 'stdout' | 'stderr' = 'stdout'): void {
            const write = sinon.stub(process[stream], 'write').callsFake((data: any) => {
                forwarded += data;
                return true;
            });
            try {
                (harness as any).handleAdapterOutput(chunk, stream);
            } finally {
                write.restore();
            }
        }

        const infoLine =
            '2026-07-02 22:27:52.116  - \u001b[32minfo\u001b[39m: test-adapter.0 (33692) starting. Version 1.2.3';
        const errorLine =
            '2026-07-02 22:27:52.136  - \u001b[31merror\u001b[39m: test-adapter.0 (33692) Connection refused 127.0.0.1:502';

        beforeEach(() => {
            forwarded = '';
        });

        describe('parseAdapterLogLine()', () => {
            it('parses level, timestamp, source and message', () => {
                const log = parseAdapterLogLine(errorLine);
                expect(log.level).to.equal('error');
                expect(log.timestamp).to.deep.equal(new Date('2026-07-02 22:27:52.136'));
                expect(log.from).to.equal('test-adapter.0');
                expect(log.message).to.equal('Connection refused 127.0.0.1:502');
            });

            it('strips the color codes from the raw line', () => {
                expect(parseAdapterLogLine(infoLine).raw).to.equal(
                    '2026-07-02 22:27:52.116  - info: test-adapter.0 (33692) starting. Version 1.2.3',
                );
            });

            it('understands all log levels', () => {
                for (const level of ['silly', 'debug', 'info', 'warn', 'error'] as const) {
                    const log = parseAdapterLogLine(`2026-07-02 22:27:52.116  - ${level}: test-adapter.0 (1) msg`);
                    expect(log.level).to.equal(level);
                    expect(log.message).to.equal('msg');
                }
            });

            it('treats lines that are no log messages as info', () => {
                const log = parseAdapterLogLine('    at Object.<anonymous> (main.js:1:1)');
                expect(log.level).to.equal('info');
                expect(log.from).to.be.undefined;
                expect(log.message).to.equal('    at Object.<anonymous> (main.js:1:1)');
            });

            it('does not choke on an unknown log level', () => {
                const line = '2026-07-02 22:27:52.116  - whatever: test-adapter.0 (1) msg';
                expect(parseAdapterLogLine(line).level).to.equal('info');
                expect(parseAdapterLogLine(line).message).to.equal(line);
            });
        });

        it('collects the log messages of the adapter', () => {
            output(`${infoLine}\n${errorLine}\n`);

            const logs = harness.getLogs();
            expect(logs).to.have.lengthOf(2);
            expect(logs[0].message).to.equal('starting. Version 1.2.3');
            expect(logs[1].level).to.equal('error');
        });

        it('forwards the output, so it stays visible during the test run', () => {
            output(`${infoLine}\n`);
            expect(forwarded).to.include('starting. Version 1.2.3');
        });

        it('reassembles lines that arrive in multiple chunks', () => {
            output(infoLine.slice(0, 40));
            expect(harness.getLogs()).to.be.empty;

            output(`${infoLine.slice(40)}\n`);
            expect(harness.getLogs()).to.have.lengthOf(1);
            expect(harness.getLogs()[0].message).to.equal('starting. Version 1.2.3');
        });

        it('handles Windows line endings and ignores empty lines', () => {
            output(`${infoLine}\r\n\r\n${errorLine}\r\n`);

            const logs = harness.getLogs();
            expect(logs).to.have.lengthOf(2);
            expect(logs[0].message).to.equal('starting. Version 1.2.3');
            expect(logs[1].message).to.equal('Connection refused 127.0.0.1:502');
        });

        it('captures stderr as well', () => {
            output(`${errorLine}\n`, 'stderr');
            expect(harness.getLogs()).to.have.lengthOf(1);
        });

        it('getLogs() can filter by log level', () => {
            output(`${infoLine}\n${errorLine}\n`);

            expect(harness.getLogs('error')).to.have.lengthOf(1);
            expect(harness.getLogs('warn')).to.be.empty;
        });

        it('getLogs() returns a copy', () => {
            output(`${infoLine}\n`);
            harness.getLogs().push({} as any);
            expect(harness.getLogs()).to.have.lengthOf(1);
        });

        it('hasLog() finds messages by RegExp, string and level', () => {
            output(`${infoLine}\n${errorLine}\n`);

            expect(harness.hasLog(/Version \d+\.\d+\.\d+/)).to.be.true;
            expect(harness.hasLog('Connection refused 127.0.0.1:502')).to.be.true;
            expect(harness.hasLog(/Connection refused/, 'error')).to.be.true;
            expect(harness.hasLog(/Connection refused/, 'warn')).to.be.false;
            expect(harness.hasLog(/not logged/)).to.be.false;
        });

        it('clearLogs() forgets the captured messages', () => {
            output(`${infoLine}\n`);
            harness.clearLogs();
            expect(harness.getLogs()).to.be.empty;
            expect(harness.hasLog(/starting/)).to.be.false;
        });
    });
});
