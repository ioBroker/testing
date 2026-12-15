import { expect } from 'chai';
import * as os from 'node:os';
import * as path from 'node:path';
import { assertCommandSucceeded, describeCommandFailure, executeCommand } from './executeCommand';

describe('executeCommand', () => {
    it('should resolve with the exit code and the piped stdout', async () => {
        const result = await executeCommand(process.execPath, ['-e', 'process.stdout.write("hello")'], {
            stdout: 'pipe',
            stderr: 'pipe',
        });
        expect(result.exitCode).to.equal(0);
        expect(result.stdout).to.equal('hello');
        expect(result.error).to.be.undefined;
    });

    it('should pass a non-zero exit code through', async () => {
        const result = await executeCommand(process.execPath, ['-e', 'process.exit(3)'], {
            stdout: 'ignore',
            stderr: 'ignore',
        });
        expect(result.exitCode).to.equal(3);
        expect(result.error).to.be.undefined;
    });

    it('should resolve instead of crashing the process when the command does not exist', async () => {
        // Without an 'error' listener, Node treats the spawn failure as an unhandled
        // 'error' event and tears down the whole test process before Mocha can report.
        const result = await executeCommand('io-broker-testing-nonexistent-command', ['--version'], {
            stdout: 'pipe',
            stderr: 'pipe',
        });
        expect(result.error).to.be.instanceOf(Error);
        expect((result.error as NodeJS.ErrnoException).code).to.equal('ENOENT');
        expect(result.exitCode).to.be.undefined;
    });

    it('should resolve instead of crashing the process when the cwd does not exist', async () => {
        const result = await executeCommand(process.execPath, ['-v'], {
            cwd: path.join(os.tmpdir(), 'io-broker-testing-nonexistent-dir'),
            stdout: 'pipe',
            stderr: 'pipe',
        });
        expect(result.error).to.be.instanceOf(Error);
        expect(result.exitCode).to.be.undefined;
    });
});

describe('describeCommandFailure()', () => {
    it('names the exit code and appends the stderr', () => {
        const message = describeCommandFailure('Installing JS-Controller (npm i)', {
            exitCode: 1,
            stderr: 'npm error code ETARGET\nnpm error notarget No matching version\n',
        });
        expect(message).to.equal(
            'Installing JS-Controller (npm i) failed (exit code 1)!\nstderr:\nnpm error code ETARGET\nnpm error notarget No matching version',
        );
    });

    it('names the error when the command could not be started', () => {
        const message = describeCommandFailure('Installing JS-Controller (npm i)', {
            error: new Error('spawn npm ENOENT'),
        });
        expect(message).to.equal('Installing JS-Controller (npm i) failed (could not be started: spawn npm ENOENT)!');
    });

    it('names the signal when the command was terminated', () => {
        const message = describeCommandFailure('Installing JS-Controller (npm i)', { signal: 'SIGTERM' });
        expect(message).to.equal('Installing JS-Controller (npm i) failed (terminated by signal SIGTERM)!');
    });

    it('uses the given reason instead of the result', () => {
        const message = describeCommandFailure(
            'Installing JS-Controller (npm i)',
            { exitCode: 0, stderr: 'npm warn something' },
            'exit code 0, but node_modules/iobroker.js-controller does not exist',
        );
        expect(message).to.equal(
            'Installing JS-Controller (npm i) failed (exit code 0, but node_modules/iobroker.js-controller does not exist)!\nstderr:\nnpm warn something',
        );
    });
});

describe('assertCommandSucceeded()', () => {
    it('does not throw for exit code 0', () => {
        expect(() => assertCommandSucceeded('npm i', { exitCode: 0, stderr: 'npm warn deprecated' })).not.to.throw();
    });

    it('throws with the exit code and the stderr for another exit code', () => {
        expect(() => assertCommandSucceeded('npm i', { exitCode: 1, stderr: 'npm error EBADENGINE' })).to.throw(
            /npm i failed \(exit code 1\)!\nstderr:\nnpm error EBADENGINE/,
        );
    });

    it('throws when the command could not be started', () => {
        expect(() => assertCommandSucceeded('npm i', { error: new Error('spawn npm ENOENT') })).to.throw(
            'could not be started: spawn npm ENOENT',
        );
    });

    it('throws when the command was terminated by a signal', () => {
        expect(() => assertCommandSucceeded('npm i', { signal: 'SIGKILL' })).to.throw('terminated by signal SIGKILL');
    });
});
