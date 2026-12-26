#!/usr/bin/env bun
// Usage: minify.mjs [source]
// Minifies source (default: okane.mjs next to this script) into okane.mjs.
// names.json maps each top-level name to its short name. Keep it in git:
// without it the next run picks new short names.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { minify } from "terser@5.44.1";

const target = join(import.meta.dir, "okane.mjs");
const namesFile = join(import.meta.dir, "names.json");
const tmp = join(import.meta.dir, "okane.tmp.mjs");
const source = process.argv[2] ?? target;

const code = readFileSync(source, "utf8");
if (code.length / code.split("\n").length > 500) {
  console.error(`${source} is already minified. Pass a new build of okane.mjs.`);
  process.exit(1);
}

const nameCache = existsSync(namesFile) ? JSON.parse(readFileSync(namesFile, "utf8")) : {};

// Terser's default order depends on how often each letter occurs in the file,
// so any edit could rename everything. This order is fixed.
const FIRST = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ$_";
const REST = `${FIRST}0123456789`;
const nth_identifier = {
  get(n) {
    let name = FIRST[n % FIRST.length];
    n = Math.floor(n / FIRST.length);
    while (n > 0) {
      n--;
      name += REST[n % REST.length];
      n = Math.floor(n / REST.length);
    }
    return name;
  },
};

const out = await minify(code, {
  module: true,
  ecma: 2022,
  nameCache,
  mangle: { nth_identifier },
  format: { comments: false },
});

try {
  writeFileSync(tmp, out.code, { mode: 0o755 });
  execFileSync("node", [tmp, "--help"], { stdio: ["ignore", "ignore", "inherit"] });
  renameSync(tmp, target);
} finally {
  rmSync(tmp, { force: true });
}
const vars = Object.fromEntries(Object.entries(nameCache.vars.props).sort(([a], [b]) => (a < b ? -1 : 1)));
writeFileSync(namesFile, `${JSON.stringify({ vars: { props: vars } }, null, 2)}\n`);
console.log(`${Buffer.byteLength(code)} -> ${Buffer.byteLength(out.code)} bytes`);
