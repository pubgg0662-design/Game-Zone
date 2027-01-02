'use strict';

const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const packageRoot = path.join(root, 'node_modules', 'firebase');
const vendorRoot = path.join(root, 'js', 'vendor');
const bundles = [
  'firebase-app-compat.js',
  'firebase-auth-compat.js',
  'firebase-firestore-compat.js'
];

fs.mkdirSync(vendorRoot, { recursive: true });

for (const name of bundles) {
  const source = path.join(packageRoot, name);
  const destination = path.join(vendorRoot, name);
  if (!fs.existsSync(source)) {
    throw new Error(`Firebase browser bundle is missing: ${source}`);
  }
  fs.copyFileSync(source, destination);
}

console.log(`Copied ${bundles.length} local Firebase Compat bundles to ${vendorRoot}`);
