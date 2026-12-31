import type { DBConnection } from './dbConnection';
export declare class AdapterSetup {
    private adapterDir;
    private testDir;
    constructor(adapterDir: string, testDir: string);
    private testAdapterDir;
    private adapterName;
    private adapterFullName;
    private appName;
    private testControllerDir;
    /**
     * Tests if the adapter is already installed in the test directory
     */
    isAdapterInstalled(): Promise<boolean>;
    /** Copies all adapter files (except a few) to the test directory */
    installAdapterInTestDir(): Promise<void>;
    /**
     * Adds an instance for an already installed adapter in the test directory
     */
    addAdapterInstance(): Promise<void>;
    /**
     * Removes what an earlier test run left of the adapter in the databases: its instances, their objects and states,
     * and the adapter object `system.adapter.<name>`.
     *
     * The adapter object has to go too: `iobroker add` only reads io-package.json when it is missing, and builds
     * the instance from it otherwise. In a test directory that is used again, the instance would get the `common`
     * and the `native` defaults of the io-package.json of the first run.
     */
    deleteOldInstances(dbConnection: DBConnection): Promise<void>;
}
