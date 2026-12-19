'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { buildSync } = require('esbuild');

const root = path.resolve(__dirname, '..');
const webDir = path.join(root, 'www');
const requiredEntries = ['index.html', 'css', 'js', 'assets'];

if (fs.existsSync(webDir) && fs.lstatSync(webDir).isSymbolicLink()) {
  throw new Error('Refusing to replace a symlink at the Android web directory.');
}

for (const entry of requiredEntries) {
  if (!fs.existsSync(path.join(root, entry))) {
    throw new Error(`Required application entry is missing: ${entry}`);
  }
}

fs.rmSync(webDir, { recursive: true, force: true });
fs.mkdirSync(webDir, { recursive: true });

for (const entry of requiredEntries) {
  fs.cpSync(path.join(root, entry), path.join(webDir, entry), { recursive: true });
}

buildSync({
  entryPoints: [path.join(root, 'js/native-runtime.js')],
  bundle: true,
  format: 'iife',
  platform: 'browser',
  target: ['es2020'],
  outfile: path.join(webDir, 'js/native-runtime.js')
});

console.log(`Staged GAMEZONE web assets in ${webDir}`);
