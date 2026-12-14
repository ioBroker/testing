import { TestHarness } from './lib/harness';
import { type TestPorts } from './lib/ports';
export interface TestAdapterOptions {
    allowedExitCodes?: (number | string)[];
    /** The loglevel to use for DB and adapter related logs */
    loglevel?: ioBroker.LogLevel;
    /** How long to wait before the adapter startup is considered successful */
    waitBeforeStartupSuccess?: number;
    /**
     * Which JS-Controller version or dist-tag should be used for the tests.
     * Default: `dev` (the nightly build of the next js-controller version). On Node.js versions the `dev` build
     * does not support, the last js-controller version that does: `7.2.2` on Node.js <= 20 and `7.2.5` on
     * Node.js 22 below 22.22.2 (js-controller 8 needs Node.js >= 22.22.2).
     * Use `latest` to test against the current js-controller release.
     * This should only be changed during active development.
     */
    controllerVersion?: string;
    /** Allows you to define additional tests */
    defineAdditionalTests?: (args: TestContext) => void;
    /**
     * The TCP ports the objects and states DBs of the test controller listen on.
     * Default: objects 19001, states 19000. Two adapter test runs on the same machine must not share
     * these ports — give each run its own pair, either here or through the environment variables
     * `IOBROKER_TESTING_OBJECTS_PORT` and `IOBROKER_TESTING_STATES_PORT` (this option wins).
     */
    ports?: Partial<TestPorts>;
}
export interface TestSuiteFn {
    (name: string, fn: (getHarness: () => TestHarness) => void): void;
}
export interface TestSuite extends TestSuiteFn {
    /** Only runs the tests inside this `suite` for the current file */
    only: TestSuiteFn;
    /** Skips running the tests inside this `suite` for the current file */
    skip: TestSuiteFn;
}
export interface TestContext {
    /**
     * Defines a test suite. At the start of each suite, the adapter will be started with a fresh environment.
     * To define tests in each suite, use describe and it as usual.
     *
     * Each suite has its own test harness, which can be retrieved using the function that is passed to the suite callback.
     */
    suite: TestSuite;
    describe: Mocha.SuiteFunction;
    it: Mocha.TestFunction;
}
export declare function testAdapter(adapterDir: string, options?: TestAdapterOptions): void;
