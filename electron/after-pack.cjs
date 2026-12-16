// electron-builder afterPack hook: drop the fully staged standalone payload
// (including node_modules and native prebuilds) into the app bundle.
// This bypasses electron-builder's own file filtering, which otherwise
// strips node_modules and dot-directories from extraResources.
"use strict";

const fs = require("node:fs");
const path = require("node:path");

exports.default = async function afterPack(context) {
  const { appOutDir, packager } = context;

  // appOutDir is the platform build dir (e.g. dist/mac-arm64); the actual
  // bundle is the *.app inside it.
  const apps = fs
    .readdirSync(appOutDir)
    .filter((name) => name.endsWith(".app"));
  const appBundle = apps.length > 0 ? path.join(appOutDir, apps[0]) : appOutDir;

  const src = path.join(packager.projectDir, "staging", "serve");
  const dest = path.join(appBundle, "Contents", "Resources", "serve");

  fs.rmSync(dest, { recursive: true, force: true });
  fs.cpSync(src, dest, { recursive: true });
  console.log(`[after-pack] staged payload -> ${dest}`);
};
