import type { DBConnection } from './dbConnection';
import { type TestPorts } from './ports';
/**
 * Returns the JS-Controller version (or dist-tag) the integration tests install when no `controllerVersion` is set.
 * This is the `dev` tag (the nightly build of the next JS-Controller version), so adapters are tested against
 * upcoming changes early. On a Node.js version that the `dev` build no longer supports, it is the last
 * JS-Controller version that still does, because `engine-strict` would make the installation fail:
 * - js-controller 7.2.3 dropped Node.js 18 and 20 => `7.2.2`
 * - js-controller 8 needs Node.js >= 22.22.2 => `7.2.5` on older Node.js 22 versions
 *
 * @param nodeVersion The Node.js version the tests run on, e.g. `process.versions.node`
 */
export declare function getDefaultControllerVersion(nodeVersion: string): string;
/** Options for {@link ControllerSetup.setupSystemConfig} */
export interface SystemConfigOptions {
    /** The ports to move the DBs to (default: 19001 / 19000) */
    ports?: Readonly<TestPorts>;
}
export declare class ControllerSetup {
    private adapterDir;
    private testDir;
    constructor(adapterDir: string, testDir: string);
    private appName;
    private adapterName;
    private testAdapterDir;
    private testControllerDir;
    private testDataDir;
    /**
     * Returns the path of the file that stores which JS-Controller version is installed in the test directory
     */
    private getControllerVersionFilePath;
    /**
     * Reads which JS-Controller version was installed in the test directory during the previous run.
     * Returns `null` if this is unknown.
     */
    private getInstalledControllerVersion;
    /**
     * Remembers which JS-Controller version is installed in the test directory
     */
    private saveInstalledControllerVersion;
    /**
     * Removes the installed dependencies and the data directory from the test directory.
     * This is necessary when switching JS-Controller versions, so no stale files and states are left behind.
     */
    private clearTestDir;
    /**
     * Creates the contents of the package.json in the test directory
     *
     * @param controllerVersion The version (or dist-tag) of JS-Controller to install
     */
    createTestDirPackageJson(controllerVersion: string): Record<string, any>;
    prepareTestDir(controllerVersion?: string): Promise<void>;
    /**
     * Tests if `setup first` has to be called after `npm i`: always for an installation that existed already, to clean
     * its databases and config. For a new one only if the installation did not create the config: js-controller >= 8
     * has no install script any more (it runs `setup first` on its first start, but the tests never start the
     * controller), and older ones only run it if npm allows it.
     *
     * @param wasJsControllerInstalled If JS-Controller was installed before `npm i`
     */
    needsSetupFirst(wasJsControllerInstalled: boolean): Promise<boolean>;
    /**
     * Tests if JS-Controller is already installed
     */
    isJsControllerInstalled(): Promise<boolean>;
    /**
     * Tests if an instance of JS-Controller is already running by attempting to connect to the Objects DB
     */
    isJsControllerRunning(): Promise<boolean>;
    /**
     * Sets up an existing JS-Controller instance for testing by executing "iobroker setup first"
     */
    setupJsController(): Promise<void>;
    /**
     * Changes the objects and states db to use alternative ports
     *
     * @param dbConnection The DB connection whose system config is changed
     * @param options Further options, e.g. the ports to move the DBs to
     */
    setupSystemConfig(dbConnection: DBConnection, options?: SystemConfigOptions): void;
    /**
     * Clears the log dir for integration tests (and creates it if it doesn't exist)
     */
    clearLogDir(): Promise<void>;
    /**
     * Clears the sqlite DB dir for integration tests (and creates it if it doesn't exist)
     */
    clearDBDir(): Promise<void>;
    /**
     * Disables all admin instances in the objects DB
     */
    disableAdminInstances(dbConnection: DBConnection): Promise<void>;
    /**
     * Disables diagnostic data reporting of the test installation (`system.config.common.diag = 'none'`),
     * like `@iobroker/dev-server` and `@iobroker/legacy-testing` do for their instances.
     * `@iobroker/plugin-sentry` then stays inactive, so errors raised during a local test run
     * are not reported to the adapter's Sentry project. On CI systems the plugin already switches itself off (`CI`).
     *
     * @param dbConnection The DB connection whose system config object is changed
     */
    disableDiagnosticReporting(dbConnection: DBConnection): Promise<void>;
}
