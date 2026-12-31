"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.AdapterSetup = void 0;
// Add debug logging for tests
const debug_1 = __importDefault(require("debug"));
const fs_extra_1 = require("fs-extra");
const path = __importStar(require("node:path"));
const adapterTools_1 = require("../../../lib/adapterTools");
const executeCommand_1 = require("../../../lib/executeCommand");
const tools_1 = require("./tools");
const debug = (0, debug_1.default)('testing:integration:AdapterSetup');
class AdapterSetup {
    adapterDir;
    testDir;
    constructor(adapterDir, testDir) {
        this.adapterDir = adapterDir;
        this.testDir = testDir;
        debug('Creating AdapterSetup...');
        this.adapterName = (0, adapterTools_1.getAdapterName)(this.adapterDir);
        this.adapterFullName = (0, adapterTools_1.getAdapterFullName)(this.adapterDir);
        this.appName = (0, adapterTools_1.getAppName)(this.adapterDir);
        this.testAdapterDir = (0, tools_1.getTestAdapterDir)(this.adapterDir, this.testDir);
        this.testControllerDir = (0, tools_1.getTestControllerDir)(this.appName, this.testDir);
        debug(`  directories:`);
        debug(`    controller: ${this.testControllerDir}`);
        debug(`    adapter:    ${this.testAdapterDir}`);
        debug(`  appName:           ${this.appName}`);
        debug(`  adapterName:       ${this.adapterName}`);
    }
    testAdapterDir;
    adapterName;
    adapterFullName;
    appName;
    testControllerDir;
    /**
     * Tests if the adapter is already installed in the test directory
     */
    async isAdapterInstalled() {
        // We expect the adapter to be installed if the dir in <testDir>/node_modules exists
        return (0, fs_extra_1.pathExists)(this.testAdapterDir);
    }
    /** Copies all adapter files (except a few) to the test directory */
    async installAdapterInTestDir() {
        debug('Copying adapter files to test directory...');
        // We install the adapter almost like it would be installed in the real world
        // Therefore pack it into a tarball and put it in the test dir for installation
        const packResult = await (0, executeCommand_1.executeCommand)('npm', ['pack', '--loglevel', 'silent'], {
            stdout: 'pipe',
            stderr: 'pipe',
        });
        if (packResult.exitCode !== 0 || typeof packResult.stdout !== 'string') {
            const errorMessage = packResult.stderr
                ? `Packing the adapter tarball failed!\nstderr: ${packResult.stderr}`
                : `Packing the adapter tarball failed!`;
            throw new Error(errorMessage);
        }
        // The last non-empty line of `npm pack`s STDOUT contains the tarball path
        const stdoutLines = packResult.stdout.trim().split(/[\r\n]+/);
        const tarballName = stdoutLines[stdoutLines.length - 1].trim();
        const tarballPath = path.resolve(this.adapterDir, tarballName);
        await (0, fs_extra_1.copy)(tarballPath, path.resolve(this.testDir, tarballName));
        await (0, fs_extra_1.unlink)(tarballPath);
        // Let npm remove the adapter in the package-lock.json file(s),
        // so that the installation in the following step
        // won't grab the cached files.
        // See https://github.com/ioBroker/testing/issues/612
        debug('Removing the adapter from package-lock.json');
        const uninstallResult = await (0, executeCommand_1.executeCommand)('npm', ['uninstall', this.adapterFullName, '--package-lock-only', '--omit=dev'], {
            cwd: this.testDir,
            stderr: 'pipe',
        });
        if (uninstallResult.error || uninstallResult.exitCode !== 0) {
            // Not fatal: the installation below still works, it may only install an older cached version of the adapter
            console.warn((0, executeCommand_1.describeCommandFailure)(`Removing ${this.adapterFullName} from package-lock.json (npm uninstall --package-lock-only in ${this.testDir})`, uninstallResult));
        }
        // Complete the package.json, so npm can do it's magic
        debug('Saving the adapter in package.json');
        const packageJsonPath = path.join(this.testDir, 'package.json');
        const packageJson = await (0, fs_extra_1.readJSON)(packageJsonPath);
        packageJson.dependencies[this.adapterFullName] = `file:./${tarballName}`;
        for (const [dep, version] of Object.entries((0, adapterTools_1.getAdapterDependencies)(this.adapterDir))) {
            // Don't overwrite the js-controller GitHub dependency with a probably lower one
            if (dep === 'js-controller') {
                continue;
            }
            packageJson.dependencies[`${this.appName}.${dep}`] = version;
        }
        await (0, fs_extra_1.writeJSON)(packageJsonPath, packageJson, { spaces: 2 });
        debug('Deleting old remains of this adapter');
        if (await (0, fs_extra_1.pathExists)(this.testAdapterDir)) {
            await (0, fs_extra_1.remove)(this.testAdapterDir);
        }
        debug('Installing adapter');
        // Defer to npm to install the controller (if it wasn't already)
        const installResult = await (0, executeCommand_1.executeCommand)('npm', ['i', '--omit=dev'], {
            cwd: this.testDir,
            stderr: 'pipe',
        });
        const installDescription = `Installing the adapter ${this.adapterFullName} (npm i --omit=dev in ${this.testDir})`;
        (0, executeCommand_1.assertCommandSucceeded)(installDescription, installResult);
        if (installResult.stderr?.trim()) {
            debug(`npm i stderr:\n${installResult.stderr.trim()}`);
        }
        if (!(await (0, fs_extra_1.pathExists)(this.testAdapterDir))) {
            throw new Error((0, executeCommand_1.describeCommandFailure)(installDescription, installResult, `exit code 0, but ${this.testAdapterDir} does not exist`));
        }
        debug('  => done!');
    }
    /**
     * Adds an instance for an already installed adapter in the test directory
     */
    async addAdapterInstance() {
        debug('Adding adapter instance...');
        // execute iobroker add <adapter> -- This also installs missing dependencies
        const addResult = await (0, executeCommand_1.executeCommand)('node', [`${this.appName}.js`, 'add', this.adapterName, '--enabled', 'false'], {
            cwd: this.testControllerDir,
            stdout: 'ignore',
            stderr: 'pipe',
        });
        if (addResult.exitCode !== 0) {
            const errorMessage = addResult.stderr
                ? `Adding the adapter instance failed!\nstderr: ${addResult.stderr}`
                : `Adding the adapter instance failed!`;
            throw new Error(errorMessage);
        }
        debug('  => done!');
    }
    /**
     * Removes what an earlier test run left of the adapter in the databases: its instances, their objects and states,
     * and the adapter object `system.adapter.<name>`.
     *
     * The adapter object has to go too: `iobroker add` only reads io-package.json when it is missing, and builds
     * the instance from it otherwise. In a test directory that is used again, the instance would get the `common`
     * and the `native` defaults of the io-package.json of the first run.
     */
    async deleteOldInstances(dbConnection) {
        debug('Removing old adapter instances...');
        const allKeys = new Set([...(await dbConnection.getObjectIDs()), ...(await dbConnection.getStateIDs())]);
        const instanceRegex = new RegExp(`^system\\.adapter\\.${this.adapterName}\\.\\d+`);
        const instanceObjsRegex = new RegExp(`^${this.adapterName}\\.\\d+\\.`);
        const belongsToAdapter = (id) => {
            return (instanceRegex.test(id) ||
                instanceObjsRegex.test(id) ||
                id === `system.adapter.${this.adapterName}` ||
                id === this.adapterName ||
                id === `${this.adapterName}.admin`);
        };
        const idsToDelete = [...allKeys].filter(id => belongsToAdapter(id));
        for (const id of idsToDelete) {
            await dbConnection.delObject(id).catch(() => { });
            await dbConnection.delState(id).catch(() => { });
        }
        debug('  => done!');
    }
}
exports.AdapterSetup = AdapterSetup;
