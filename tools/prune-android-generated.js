'use strict';

const fs = require('node:fs');
const path = require('node:path');

const cordovaConfig = path.resolve(__dirname, '../android/app/src/main/res/xml/config.xml');
fs.rmSync(cordovaConfig, { force: true });
