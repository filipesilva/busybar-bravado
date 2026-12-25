// Run by `npm version`: copies the new version from package.json into the manifest of the app.
import { readFileSync, writeFileSync } from "node:fs";

const file = new URL("../src/appmeta/manifest.json", import.meta.url);
const manifest = { ...JSON.parse(readFileSync(file, "utf8")), version: process.env.npm_package_version };
writeFileSync(file, `${JSON.stringify(manifest, null, 2)}\n`);
