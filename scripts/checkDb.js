#!/usr/bin/env node
/**
 * Guard that runs before `npm run dev` / `npm start`.
 *
 * better-sqlite3 is a native module. If the installed binary was built for a
 * different Node version (e.g. you switched Node versions, or the repo was
 * installed on CI with a different Node), requiring it throws an ABI mismatch
 * error and the bot crashes on startup.
 *
 * This script tries to load the module. On an ABI error it runs
 * `npm rebuild better-sqlite3` to recompile the binary against the *current*
 * Node, then re-tries. If it still fails, it exits non-zero so the run
 * stops with a clear message instead of a cryptic uncaughtException.
 */
const { execSync } = require("node:child_process");
const path = require("node:path");

function tryRequire() {
  // Cache-bust so a fresh ABI state is always checked after a rebuild.
  delete require.cache[require.resolve("better-sqlite3")];
  require("better-sqlite3");
}

function isFixableError(err) {
  const msg = String((err && err.message) || err);
  // ABI mismatch (binary built for a different Node) or missing binary
  // (build produced no .node file). Both are fixed by a rebuild.
  return /NODE_MODULE_VERSION|was compiled against a different|re-compiling or re-installing|Could not locate the bindings file|Cannot find module|The specified module could not be found/i.test(msg);
}

try {
  tryRequire();
  console.log("[checkDb] better-sqlite3 OK for Node " + process.version);
} catch (err) {
  if (!isFixableError(err)) {
    console.error("[checkDb] better-sqlite3 failed to load:");
    console.error(err && err.stack ? err.stack : err);
    process.exit(1);
  }
  console.log("[checkDb] better-sqlite3 unavailable/mismatched — rebuilding for Node " + process.version + " ...");
  try {
    execSync("npm rebuild better-sqlite3", {
      cwd: path.resolve(__dirname, ".."),
      stdio: "inherit",
      env: process.env,
    });
  } catch (rebuildErr) {
    console.error(
      "[checkDb] rebuild failed:\n" +
        (rebuildErr && rebuildErr.message ? rebuildErr.message : rebuildErr),
    );
    console.error(
      "[checkDb] Manual fix: run `npm rebuild better-sqlite3` (or `npm run rebuild:db`), " +
        "then re-run. A C/C++ toolchain may be required if no prebuilt binary exists " +
        "for your platform/Node.",
    );
    process.exit(1);
  }
  try {
    tryRequire();
    console.log("[checkDb] better-sqlite3 rebuilt OK");
  } catch (err2) {
    console.error("[checkDb] still failing after rebuild:");
    console.error(err2 && err2.stack ? err2.stack : err2);
    process.exit(1);
  }
}
