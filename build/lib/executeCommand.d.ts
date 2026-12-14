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
export declare function describeCommandFailure(description: string, result: ExecuteCommandResult, reason?: string): string;
/**
 * Throws an error with the reason and the stderr of the command, if it could not be started or did not exit with code 0
 *
 * @param description What the command was supposed to do, e.g. "Installing JS-Controller (npm i)"
 * @param result The result of `executeCommand`
 */
export declare function assertCommandSucceeded(description: string, result: ExecuteCommandResult): void;
export declare function executeCommand(command: string, options?: Partial<ExecuteCommandOptions>): Promise<ExecuteCommandResult>;
/**
 * Executes a command and returns the exit code and (if requested) the stdout
 *
 * @param command The command to execute
 * @param args The command line arguments for the command
 * @param options (optional) Some options for the command execution
 */
export declare function executeCommand(command: string, args: string[], options?: Partial<ExecuteCommandOptions>): Promise<ExecuteCommandResult>;
