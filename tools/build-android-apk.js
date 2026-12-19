'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const root = path.resolve(__dirname, '..');
const androidDir = path.join(root, 'android');
const wrapper = process.platform === 'win32' ? 'gradlew.bat' : './gradlew';
const result = spawnSync(wrapper, ['--no-daemon', 'assembleDebug'], {
  cwd: androidDir,
  shell: process.platform === 'win32',
  stdio: 'inherit'
});

if (result.error) throw result.error;
if (result.status !== 0) process.exit(result.status || 1);

const source = path.join(androidDir, 'app/build/outputs/apk/debug/app-debug.apk');
if (!fs.existsSync(source)) {
  throw new Error(`Gradle completed without producing the expected APK: ${source}`);
}

const outputDir = path.join(root, 'dist');
const output = path.join(outputDir, 'GAMEZONE.apk');
fs.mkdirSync(outputDir, { recursive: true });
fs.copyFileSync(source, output);

const sizeBytes = fs.statSync(output).size;
console.log(`Created ${output} (${sizeBytes} bytes)`);
