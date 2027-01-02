'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');

const root = path.join(__dirname, '..');

test('browser entry point does not load Android-only presentation', () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const runtime = fs.readFileSync(path.join(root, 'js/native-runtime.js'), 'utf8');

  assert.doesNotMatch(html, /android\.css/);
  assert.match(runtime, /capacitor\.getPlatform\(\) === 'android'/);
  assert.match(runtime, /capacitor\.isNativePlatform\(\)/);
});

test('Firestore compat scripts are local and CSP only allows Firestore API connections', () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const vendor = fs.readFileSync(path.join(root, 'tools/vendor-firebase.js'), 'utf8');
  const config = fs.readFileSync(path.join(root, 'js/sync-config.js'), 'utf8');

  assert.match(html, /src="js\/vendor\/firebase-app-compat\.js"/);
  assert.match(html, /src="js\/vendor\/firebase-auth-compat\.js"/);
  assert.match(html, /src="js\/vendor\/firebase-firestore-compat\.js"/);
  assert.match(html, /connect-src 'self' https:\/\/firestore\.googleapis\.com https:\/\/\*\.googleapis\.com/);
  assert.doesNotMatch(html, /src="https?:\/\//);
  assert.match(vendor, /firebase-app-compat\.js/);
  assert.match(vendor, /firebase-firestore-compat\.js/);
  const configContext = {};
  vm.runInNewContext(config, configContext);
  const syncConfig = configContext.GZ.syncConfig;
  assert.equal(syncConfig.enabled, true);
  assert.equal(syncConfig.collection, 'runs');
  for (const name of ['projectId', 'apiKey', 'authDomain', 'appId']) {
    assert.equal(typeof syncConfig[name], 'string');
    assert.ok(syncConfig[name].trim(), `${name} is missing`);
  }
  for (const name of ['firebase-app-compat.js', 'firebase-auth-compat.js', 'firebase-firestore-compat.js']) {
    assert.ok(fs.statSync(path.join(root, 'js/vendor', name)).size > 0, `${name} is missing`);
  }
});

test('Firestore rules permit strict run reads and creates but deny mutation and deletion', () => {
  const rules = fs.readFileSync(path.join(root, 'firestore.rules'), 'utf8');

  assert.match(rules, /allow read: if true/);
  assert.match(rules, /allow create: if/);
  assert.match(rules, /request\.auth != null/);
  assert.match(rules, /request\.resource\.data\.ownerUid == request\.auth\.uid/);
  assert.match(rules, /keys\(\)\.hasAll/);
  assert.match(rules, /keys\(\)\.hasOnly/);
  assert.match(rules, /request\.resource\.data\.finalScore >= 0/);
  assert.match(rules, /request\.resource\.data\.finalScore <= 100/);
  assert.match(rules, /request\.resource\.data\.runId == runId/);
  assert.match(rules, /allow update, delete: if false/);
});

test('Android presentation selectors are scoped to the Android body class', () => {
  const css = fs.readFileSync(path.join(root, 'css/android.css'), 'utf8');
  const selectorBlocks = css.split('{').slice(0, -1);

  for (const block of selectorBlocks) {
    const selector = block.split('}').pop().trim();
    if (selector.startsWith('@')) continue;

    for (const item of selector.split(',')) {
      assert.ok(
        item.trim().startsWith('body.platform-android'),
        `Android CSS selector is not platform-scoped: ${item.trim()}`
      );
    }
  }
});

test('platform copy keeps browser wording and selects Android wording only after native detection', () => {
  const uiSource = fs.readFileSync(path.join(root, 'js/ui.js'), 'utf8');
  const bodyClasses = new Set();
  const context = {
    window: { GZ: { art: { icon: () => '' } } },
    document: {
      body: { classList: { contains: (name) => bodyClasses.has(name) } }
    }
  };

  vm.runInNewContext(uiSource, context);

  assert.equal(context.window.GZ.ui.platformCopy('laptop copy', 'device copy'), 'laptop copy');
  bodyClasses.add('platform-android');
  assert.equal(context.window.GZ.ui.platformCopy('laptop copy', 'device copy'), 'device copy');
});

test('Android hides home promotional badges and renders the footer device copy', () => {
  const welcome = fs.readFileSync(path.join(root, 'js/screens/welcome.js'), 'utf8');
  const runtime = fs.readFileSync(path.join(root, 'js/native-runtime.js'), 'utf8');
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');

  assert.match(welcome, /Four quick games in one app/);
  assert.match(welcome, /GZ\.ui\.isAndroid\(\)/);
  assert.match(runtime, /data-android-copy/);
  assert.match(html, /data-android-copy="Play offline\. With sharing enabled, nicknames and scores can sync when online\."/);
});

test('Android home start copy is touch-specific while browser keyboard copy remains', () => {
  const welcome = fs.readFileSync(path.join(root, 'js/screens/welcome.js'), 'utf8');

  assert.match(welcome, /platformCopy\(\s*'Press start <span class="key">Enter<\/span>',\s*'Tap to start'/);
  assert.match(welcome, /event\.key !== 'Enter'/);
});

test('Android instruction start action stays in the phone viewport', () => {
  const css = fs.readFileSync(path.join(root, 'css/android.css'), 'utf8');

  assert.match(css, /body\.platform-android \.brief\s*\{[^}]*padding-bottom:/);
  assert.match(css, /body\.platform-android \.brief__actions\s*\{[^}]*position: fixed/);
  assert.match(css, /body\.platform-android \.brief__actions\s*\{[^}]*bottom: max\(16px, env\(safe-area-inset-bottom, 0px\)\)/);
  assert.match(css, /body\.platform-android \.brief__actions-right \.btn\s*\{[^}]*width: 100%/);
});

test('Android leaderboard uses compact responsive cards while browser tables stay in place', () => {
  const leaderboard = fs.readFileSync(path.join(root, 'js/screens/leaderboard.js'), 'utf8');
  const css = fs.readFileSync(path.join(root, 'css/android.css'), 'utf8');

  assert.match(leaderboard, /GZ\.leaderboard\.overall\(state, \{ limit: limit \}\)/);
  assert.match(leaderboard, /GZ\.leaderboard\.game\(state, gameId, \{ limit: limit \}\)/);
  assert.match(leaderboard, /rankedCards\(rows, 400, 'Completed'\)/);
  assert.match(leaderboard, /rankedCards\(rows, 100, 'Achieved'\)/);
  assert.match(leaderboard, /progressCards\(pending\)/);
  assert.match(leaderboard, /row\.isGuest && row\.nickname !== GZ\.config\.GUEST_NICKNAME/);
  assert.match(leaderboard, /class="score-table"/);
  assert.match(css, /body\.platform-android \.board__panel-head \.tabs[\s\S]*?grid-template-columns: repeat\(6, minmax\(0, 1fr\)\)/);
  assert.match(css, /body\.platform-android \.board__panel-head \.tab:nth-child\(4\)/);
  assert.match(css, /body\.platform-android \.board \.android-rank-card__name[\s\S]*?overflow-wrap: anywhere/);
  assert.match(css, /body\.platform-android \.board \.android-rank-card__meta[\s\S]*?grid-template-columns: repeat\(2, minmax\(0, 1fr\)\)/);
  assert.match(css, /body\.platform-android::before\s*\{[^}]*height: env\(safe-area-inset-top, 0px\)/);
  assert.match(css, /body\.platform-android::after\s*\{[^}]*height: env\(safe-area-inset-bottom, 0px\)/);
  assert.doesNotMatch(css, /\.score-table/);
});

test('debug build writes the requested GAMEZONE.apk filename', () => {
  const buildScript = fs.readFileSync(path.join(root, 'tools/build-android-apk.js'), 'utf8');
  const gradle = fs.readFileSync(path.join(root, 'android/app/build.gradle'), 'utf8');
  assert.match(buildScript, /'GAMEZONE\.apk'/);
  assert.match(gradle, /versionCode\s+2/);
  assert.match(gradle, /versionName\s+"1\.1\.0"/);
});

test('Android keeps app data device-local and limits shared files to app cache', () => {
  const manifest = fs.readFileSync(path.join(root, 'android/app/src/main/AndroidManifest.xml'), 'utf8');
  const filePaths = fs.readFileSync(path.join(root, 'android/app/src/main/res/xml/file_paths.xml'), 'utf8');
  const legacyBackupRules = fs.readFileSync(path.join(root, 'android/app/src/main/res/xml/backup_rules.xml'), 'utf8');
  const extractionRules = fs.readFileSync(path.join(root, 'android/app/src/main/res/xml/data_extraction_rules.xml'), 'utf8');
  const packageConfig = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));

  assert.match(manifest, /android:allowBackup="false"/);
  assert.match(manifest, /android:fullBackupContent="@xml\/backup_rules"/);
  assert.match(manifest, /android:dataExtractionRules="@xml\/data_extraction_rules"/);
  assert.doesNotMatch(manifest, /android:name="android\.permission\.INTERNET"/);
  assert.doesNotMatch(manifest, /android:usesCleartextTraffic="true"/);
  assert.doesNotMatch(manifest, /android:debuggable=/);
  assert.equal((manifest.match(/android:exported="true"/g) || []).length, 1);
  const backupDomains = [
    'root', 'file', 'database', 'sharedpref', 'external',
    'device_root', 'device_file', 'device_database', 'device_sharedpref'
  ];
  const transferSections = ['cloud-backup', 'device-transfer', 'cross-platform-transfer'];
  for (const domain of backupDomains) {
    const exclusion = `<exclude domain="${domain}" path="."`;
    assert.ok(legacyBackupRules.includes(exclusion), `Legacy backups include ${domain}`);
    for (const section of transferSections) {
      const sectionMatch = extractionRules.match(
        new RegExp(`<${section}\\b[^>]*>([\\s\\S]*?)<\\/${section}>`)
      );
      assert.ok(sectionMatch && sectionMatch[1].includes(exclusion), `${section} includes ${domain}`);
    }
  }
  assert.match(packageConfig.scripts['android:sync'], /prune-android-generated\.js/);
  assert.equal(fs.existsSync(path.join(root, 'android/app/src/main/res/xml/config.xml')), false);
  assert.match(filePaths, /<cache-path\b/);
  assert.doesNotMatch(filePaths, /<external(?:-files|-cache)?-path\b/);
});

test('adaptive launcher icon uses transparent foreground over GAMEZONE amber branding', () => {
  const regular = fs.readFileSync(path.join(root, 'android/app/src/main/res/mipmap-anydpi-v26/ic_launcher.xml'), 'utf8');
  const round = fs.readFileSync(path.join(root, 'android/app/src/main/res/mipmap-anydpi-v26/ic_launcher_round.xml'), 'utf8');
  const background = fs.readFileSync(path.join(root, 'android/app/src/main/res/values/ic_launcher_background.xml'), 'utf8');
  const originalArt = fs.readFileSync(path.join(root, 'assets/art/favicon.svg'), 'utf8');

  assert.match(originalArt, /fill="#F2A93B"/);
  assert.match(background, /#F2A93B/);
  assert.match(regular, /@mipmap\/ic_launcher_foreground/);
  assert.match(round, /@mipmap\/ic_launcher_foreground/);
  assert.doesNotMatch(regular + round, /scaled|monochrome/i);

  const densitySizes = {
    mdpi: 108,
    hdpi: 162,
    xhdpi: 216,
    xxhdpi: 324,
    xxxhdpi: 432
  };
  for (const [density, size] of Object.entries(densitySizes)) {
    const foreground = fs.readFileSync(
      path.join(root, `android/app/src/main/res/mipmap-${density}/ic_launcher_foreground.png`)
    );
    assert.equal(foreground.toString('hex', 0, 8), '89504e470d0a1a0a');
    assert.equal(foreground.readUInt32BE(16), size);
    assert.equal(foreground.readUInt32BE(20), size);
    assert.equal(foreground[25], 6, `${density} foreground must include an alpha channel`);
  }
});
