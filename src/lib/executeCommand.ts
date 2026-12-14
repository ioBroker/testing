import { type SpawnOptions, spawn } from 'node:child_process';

const isWindows = /^win/.test(process.platform);

export interface ExecuteCommandOptions {
    /** Whether the executed command should be logged to the stdout. Default: false */
    logCommandExecution: boolean;
    /** The directory to execute the command in */
    cwd: string;
    /** Where to redirect the stdin. Default: process.stdin */
    stdin: NodeJS.ReadStream;
    /** A writing stream to redirect the stdout, "ignore" to ignore it or "pipe" to return it as a string. Default: process.stdout */
    stdout: NodeJS.WriteStream | 'pipe' | 'ignore';
    /** A writing stream to redirect the stderr, "ignore" to ignore it or "pipe" to return it as a string. Default: process.stderr */
    stderr: NodeJS.WriteStream | 'pipe' | 'ignore';
}

export interface ExecuteCommandResult {
    /** The exit code of the spawned process */
    exitCode?: number;
    /** The signal the process received before termination */
    signal?: string;
    /** If options.stdout was set to "buffer", this contains the stdout of the spawned process */
    stdout?: string;
    /** If options.stderr was set to "buffer", this contains the stderr of the spawned process */
    stderr?: string;
    /** The error that prevented the process from being spawned, if it could not be started at all */
    error?: Error;
}

/**
 * Builds the message of an error for a command that did not succeed: why (could not be started, exit code or
 * signal) and what it wrote to stderr, if that was piped
 *
 * @param description What the command was supposed to do, e.g. "Installing JS-Controller (npm i)"
 * @param result The result of `executeCommand`
 * @param reason (optional) Why it failed, if not because of the result, e.g. a missing file after exit code 0
 */
export function describeCommandFailure(description: string, result: ExecuteCommandResult, reason?: string): string {
    let why: string;
    if (reason) {
        why = reason;
    } else if (result.error) {
        why = `could not be started: ${result.error.message}`;
    } else if (result.signal) {
        why = `terminated by signal ${result.signal}`;
    } else {
        why = `exit code ${result.exitCode}`;
    }
    let message = `${description} failed (${why})!`;
    const stderr = result.stderr?.trim();
    if (stderr) {
        message += `\nstderr:\n${stderr}`;
    }
    return message;
}

/**
 * Throws an error with the reason and the stderr of the command, if it could not be started or did not exit with code 0
 *
 * @param description What the command was supposed to do, e.g. "Installing JS-Controller (npm i)"
 * @param result The result of `executeCommand`
 */
export function assertCommandSucceeded(description: string, result: ExecuteCommandResult): void {
    if (!result.error && result.exitCode === 0) {
        return;
    }
    throw new Error(describeCommandFailure(description, result));
}

export function executeCommand(
    command: string,
    options?: Partial<ExecuteCommandOptions>,
): Promise<ExecuteCommandResult>;

/**
 * Executes a command and returns the exit code and (if requested) the stdout
 *
 * @param command The command to execute
 * @param args The command line arguments for the command
 * @param options (optional) Some options for the command execution
 */
export function executeCommand(
    command: string,
    args: string[],
    options?: Partial<ExecuteCommandOptions>,
): Promise<ExecuteCommandResult>;

/**
 * Executes a command and returns the exit code and (if requested) the stdout
 *
 * @param command The command to execute
 * @param argsOrOptions The command line arguments for the command
 * @param options (optional) Some options for the command execution
 */
export function executeCommand(
    command: string,
    argsOrOptions?: string[] | Partial<ExecuteCommandOptions>,
    options?: Partial<ExecuteCommandOptions>,
): Promise<ExecuteCommandResult> {
    return new Promise(resolve => {
        let args: string[] | undefined;
        if (Array.isArray(argsOrOptions)) {
            args = argsOrOptions;
        } else if (argsOrOptions && typeof argsOrOptions === 'object') {
            // no args were given
            options = argsOrOptions;
        }
        if (options == null) {
            options = {};
        }
        if (args == null) {
            args = [];
        }

        const spawnOptions: SpawnOptions = {
            stdio: [options.stdin || process.stdin, options.stdout || process.stdout, options.stderr || process.stderr],
            windowsHide: true,
        };
        if (options.cwd != null) {
            spawnOptions.cwd = options.cwd;
        }

        // Fix npm / node executable paths on Windows
        if (isWindows) {
            if (command === 'npm') {
                command += '.cmd';
                // Needed since Node.js v18.20.2 and v20.12.2
                // https://github.com/nodejs/node/releases/tag/v18.20.2
                spawnOptions.shell = true;
            } else if (command === 'node') {
                command += '.exe';
            }
        }

        if (options.logCommandExecution == null) {
            options.logCommandExecution = false;
        }
        if (options.logCommandExecution) {
            console.log(`executing: ${command} ${args.join(' ')}`);
        }

        // Now execute the npm process and avoid throwing errors
        try {
            let bufferedStdout: string | undefined;
            let bufferedStderr: string | undefined;
            const cmd = spawn(command, args, spawnOptions)
                .on('error', error => {
                    // The process could not be spawned at all - e.g. the command does not
                    // exist or the cwd is missing. Without a listener, Node treats this as
                    // an unhandled 'error' event and tears down the entire test process
                    // with a stack trace from node:internal, which tells the adapter
                    // developer nothing about the actual cause.
                    // Node emits 'close' after 'error' in this case; that second resolve
                    // is a no-op because the promise is already settled.
                    resolve({
                        error,
                        stdout: bufferedStdout,
                        stderr: bufferedStderr,
                    });
                })
                .on('close', (code, signal) => {
                    resolve({
                        exitCode: code ?? undefined,
                        signal: signal ?? undefined,
                        stdout: bufferedStdout,
                        stderr: bufferedStderr,
                    });
                });
            // Capture stdout/stderr if requested
            if (options.stdout === 'pipe') {
                bufferedStdout = '';
                cmd.stdout!.on('data', (chunk: Buffer | string) => {
                    if (Buffer.isBuffer(chunk)) {
                        chunk = chunk.toString('utf8');
                    }
                    bufferedStdout! += chunk;
                });
            }
            if (options.stderr === 'pipe') {
                bufferedStderr = '';
                cmd.stderr!.on('data', (chunk: Buffer | string) => {
                    if (Buffer.isBuffer(chunk)) {
                        chunk = chunk.toString('utf8');
                    }
                    bufferedStderr! += chunk;
                });
            }
        } catch (error) {
            // `spawn` can also throw synchronously, e.g. on invalid arguments. There is no
            // child process in that case, so neither 'close' nor 'error' will ever fire and
            // the promise would stay pending forever.
            resolve({ error: error as Error });
        }
    });
}
