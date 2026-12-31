## Changelog

<!--
	PLACEHOLDER for the next version:
	## **WORK IN PROGRESS**
-->
## **WORK IN PROGRESS**
* (@Garfonso) Fixed: in a test directory that is used again, the integration tests started the adapter with the `common` and the `native` defaults of the `io-package.json` of the first run. Only the instances were removed before a run, not the adapter object `system.adapter.<name>`, and `iobroker add` builds the instance from that object when it exists. A new setting with a default was missing in local test runs, while CI, which starts with an empty directory, had it

## 6.3.6 (2026-12-15)
* (@GermanBluefox) Fixed: when `npm i` in the test directory failed, the integration tests went on as if nothing had happened, because the exit code was ignored and npm's error output was thrown away. They failed later with an unrelated message, and the cause was nowhere in the log. Installing JS-Controller or the adapter now fails right away with npm's exit code and its stderr, and also when npm exits with code 0 but the package is not in `node_modules`. A failing `npm uninstall --package-lock-only` before the adapter installation is printed as a warning

## 6.3.5 (2026-12-14)
* (@GermanBluefox) Fixed: on Node.js 22 below 22.22.2 the integration tests could not install JS-Controller, because the default `dev` build (js-controller 8) needs Node.js >= 22.22.2 and the test installation uses `engine-strict`. Without a `controllerVersion`, js-controller 7.2.5 is installed there now, like 7.2.2 on Node.js <= 20
* (@GermanBluefox) Updated the dependencies: `axios` 1.22 and `@types/sinon` 22.0.2; for development `@iobroker/types` 8.0.0 and the TypeScript base config for Node.js 22

## 6.3.4 (2026-11-29)
* (@GermanBluefox) Fixed: the integration tests with js-controller 8 got no database and no `iobroker.json` on a new test installation. js-controller 8 has no install script any more (npm >= 12 skips them anyway), it runs `setup first` on its first start instead, but the tests never start the controller (ioBroker/ioBroker.js-controller#3673). `setup first` is now also called after `npm i` when the installation did not create `iobroker.json`; with an older js-controller whose install script did it, nothing changes

## 6.3.3 (2026-11-23)
* (@GermanBluefox) Fixed: `harness.stopAdapter()` hung with js-controller >= 8.0.0-alpha.23, because since then the adapter only accepts a `sigKill` from the controller of its own host (ioBroker/ioBroker.js-controller#3568) and the harness sent it from `system.host.testing`. The `sigKill` now comes from the host name the adapter process resolves (`IOB_HOSTNAME`, `system.hostname` of the system config, the host name of the OS), so the adapter stops right away instead of being killed after the stop timeout (#757)

## 6.3.2 (2026-11-08)
* (@hombach) Fixed: `@iobroker/testing` no longer pulls `esbuild@0.11` (GHSA-67mh-4wv8-2f99) into every adapter. `@alcalzone/esbuild-register` is removed from the dependencies. TypeScript adapters are now started with [`tsx`](https://tsx.is) (`node --import tsx`) instead of `@alcalzone/esbuild-register`. `tsx` is installed in the integration test directory only and depends on a current `esbuild`

## 6.3.1 (2026-10-13)
* (Garfonso) Fixed: with npm >= 12 the test installation stayed empty, because npm blocks the install scripts of js-controller (`setup first`) and esbuild. Both are now listed in `allowScripts` of the generated `package.json`

## 6.3.0 (2026-09-29)
* (@krobipd) The test installation now has diagnostic data reporting turned off (`system.config.common.diag = 'none'`), like `@iobroker/dev-server` and `@iobroker/legacy-testing`. Until now, whether `@iobroker/plugin-sentry` reported errors of a local integration test run (e.g. `DB closed` on shutdown) to the adapter's Sentry project depended on the plugin state the controller setup happened to leave behind; on CI systems the plugin already switches itself off

## 6.2.2 (2026-09-14)
* (@krobipd) Added: the ports of the test controller's objects and states DBs can be set — `ports: { objects, states }` in the integration test options, or the environment variables `IOBROKER_TESTING_OBJECTS_PORT` / `IOBROKER_TESTING_STATES_PORT` — so two adapter test runs can share one machine; until now both always used 19001/19000 and the second run collided with the first
* (@GermanBluefox) The integration tests now fail right away with a clear message when the port of the objects or states DB is already in use, instead of hanging until the timeout
* (@GermanBluefox) Added the check of `io-package.json` against its JSON schema (the same one the repochecker uses). It can be turned off with `tests.packageFiles(dir, { ignoreIoPackageValidation: true })`

## 6.2.1 (2026-09-10)
* (@GermanBluefox) Added the check of JSON config files

## 6.1.0 (2026-09-06)
* (@GermanBluefox) The test harness now captures the log output of the adapter under test. It can be checked with the new methods `harness.getLogs()`, `harness.hasLog()` and `harness.clearLogs()`
* (@GermanBluefox) **BREAKING**: `harness.changeAdapterConfig()` now automatically encrypts the `native` properties that are listed in the instance object's `encryptedNative`. Tests that encrypted such values themselves must pass them in plain text now
* (@GermanBluefox) Added `harness.getAdapterConfig()`, which reads the instance object and decrypts the `encryptedNative` properties
* (@GermanBluefox) Added `harness.encryptValue()` and `harness.decryptValue()` for manual encryption/decryption
* (@copilot) The integration test directory is now cleaned up automatically when the requested js-controller version differs from the one installed by the previous run

## 6.0.0 (2026-09-05)
* (@krobipd) Fixed: a command that cannot be spawned (missing executable, missing cwd) no longer terminates the whole test process with an unhandled 'error' event - `executeCommand` now resolves with the error instead
* (@mcm1957) Add validation to fail if a "prepare" script is defined in the "scripts" section of package.json
* (@GermanBluefox) Breaking: Dropped support for Node.js 18 and 20

## 5.3.0 (2026-07-11)
* (@GermanBluefox) Pin js-controller to 7.2.2 on Node.js <= 20, as 7.2.3 dropped support for Node.js 18 and 20 (only applies when no explicit `controllerVersion` is set)
* (@GermanBluefox) Migrated to TypeScript 6: removed the unused `paths` mapping that is no longer allowed without `baseUrl` under TS6

## 5.2.2 (2025-11-08)
* (@Apollon77/@copilot) Exclude admin/tsconfig.json from strict JSON validation as it may contain JSON5 syntax
* (@Apollon77/@copilot) Add JSON validation for package.json and io-package.json in the base directory

## 5.2.1 (2025-11-08)
* (@Apollon77/@copilot) Add validation for JSON files in admin/ and admin/i18n/ directories
* (@Apollon77/@copilot) Logs npm and installation errors to the console for easier debugging
* (@Apollon77/@copilot) Add validation to fail if iobroker.js-controller is listed as a package.json dependency
* (@Apollon77/@copilot) Add support for TypeScript-only adapters that use .ts files as the main entry point without transpilation
* (@Apollon77/@copilot) Re-enabled validation checks for README.md and LICENSE files in packageFiles tests

## 5.1.1 (2025-08-31)
* (@Apollon77) Downgrades chai-as-promised type dependency to the same major as the main dependency

## 5.1.0 (2025-08-24)
* (mcm1957) type definitions for chai, mocha and sinon have been moved to dependencies to deliver them to adapter repositories
* NOTE: the above change allows removal of chai / mocha / sinon dependencies from adapter package.jsons

## 5.0.4 (2025-03-24)
* Corrected the `delState` method in the adapter mock

## 5.0.3 (2025-01-23)
* Packages were updated

## 5.0.0 (2024-09-14)
* Types were migrated to '@iobroker/types' from '@types/iobroker'

## 4.1.3 (2024-04-17)
* Allow (deprecated) HTML as admin UI in package tests, so old adapters using HTML UI can still utilize the rest of the package tests

## 4.1.2 (2024-04-17)
* Fix: Use shell to spawn `npm` on Windows to prevent hanging
* Fix: Duplicate logging of `=> false` when testing if JS controller is running

## 4.1.1 (2024-03-05)
* Add support for the new `licenseInformation` field in `io-package.json`
* Add test for the `tier` field in `io-package.json`
* Honor `onlyWWW` flag in `io-package.json`

## 4.1.0 (2022-08-30)
* Support for specifying the JS-Controller version in integration tests

## 4.0.0 (2022-08-28)
* BREAKING: Dropped support for Node.js 12
* Allow skipping test suites (`suite.skip()`) and running single test suites (`suite.only()`)

## 3.0.2 (2022-05-15)
* Fix: Replace the `harness` argument to the `suite()` function with a `getHarness()` function to avoid accessing a stale harness.

## 3.0.1 (2022-05-09)
* BREAKING: The function signature of `defineAdditionalTests` in integration tests has changed. All user-defined integration tests must now be grouped in one or more `suite` blocks. The adapter will now only be started at the beginning of each suite. See the documentation for details.
* BREAKING: The function signature of `harness.startAdapterAndWait` has changed. It now accepts a boolean as the first parameter which controls whether to wait for the `alive` state (`false`) or the `info.connection` state (`true`).

## 2.6.0 (2022-04-18)
* The loglevel for the adapter and DB instances is now configurable and defaults to `"debug"` in both cases

## 2.5.6 (2022-03-05)
* Allow immediate exit with code `0` for `once` and `subscribe` adapters too

## 2.5.5 (2022-03-04)
* Allow immediate exit with code `0` for `schedule` adapters
* Check that `npm` is not listed as a local dependency in `package.json`
* Updated dependencies

## 2.5.4 (2022-02-02)
* Modifying ioBroker databases now uses the same methods that JS-Controller uses internally. This ensures that the testing is compatible with the `jsonl` database format.
* Testing adapters with adapter dependencies that try to access the databases during installation now works.

## 2.5.2 (2021-09-18)
* Fix: `adminUI.config` is now respected for the config UI check and JSON config is allowed too
* Updated dependencies
* Modernized build process

## 2.5.1 (2021-09-05)
* We now use the nightly js-controller dev builds instead of GitHub installation

## 2.4.4 (2021-03-14)
* Fix error: `iopackContent.common.titleLang` is not iterable

## 2.4.3 (2021-03-12)
* Fix: The adapter main file now correctly gets located when it is only defined in `package.json`, not `io-package.json`

## 2.4.2 (2021-01-06)
* Fixed compatibility with the reworked database classes
* Improved shutdown behavior of the adapter

## 2.4.1 (2021-01-01)
* Fixed a bug where the wrong `js-controller` dependency would be installed

## 2.4.0 (2020-12-07)
* Unit tests for adapter startup were removed and only log a warning that you can remove them
* Upgrade many packages

## 2.3.0 (2020-08-20)
* Added missing async functions to adapter mock
* Fixed: `TypeError "Cannot redefine property readyHandler"` when using `createMocks` more than once
* Upgrade to `@types/iobroker` v3.0.12

## 2.2.0 (2020-04-15)
* Upgrade to `@types/iobroker` v3.0.2
* Added mocks for `supportsFeature`, `getPluginInstance`, `getPluginConfig`

## 2.1.0 (2020-03-01)
* **Integration tests:** For Node.js >= 10, the `engine-strict` flag is now set to `true` to be in line with newer ioBroker installations

## v2.0.2
* **Unit tests:** added mocks for `getAbsoluteDefaultDataDir` and `getAbsoluteInstanceDataDir`

Sorry, there isn't more yet.
