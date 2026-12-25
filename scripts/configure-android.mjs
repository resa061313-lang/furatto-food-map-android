#!/usr/bin/env node
/* scripts/configure-android.mjs
 * ----------------------------------------------------------------------
 * `npx cap add android` / `npx cap sync android` 직후, GitHub Actions 에서 실행된다.
 *
 *  1) www/config.js 의 AdMob 앱 ID(admob.appId)를 읽어
 *     · android/app/src/main/AndroidManifest.xml 의 <application> 안에
 *       com.google.android.gms.ads.APPLICATION_ID 메타데이터(@string/admob_app_id) 주입
 *     · android/app/src/main/res/values/strings.xml 에 admob_app_id 추가
 *     → 값이 자리표시(~TEST_APP_ID)거나 형식이 틀리면 Google 공식 테스트 앱 ID로 대체
 *  2) 권한 주입: INTERNET · ACCESS_NETWORK_STATE · ACCESS_FINE_LOCATION · ACCESS_COARSE_LOCATION
 *     (GPS '내 주변' 기능 + OpenStreetMap 타일/광고)
 *     + uses-feature(gps/location, required=false) — GPS 없는 기기에도 설치되게
 *  3) 앱 이름(app_name · title_activity_main) 을 capacitor.config.json 의 appName 으로 통일
 *  4) applicationId 가 capacitor.config.json 의 appId 와 같은지 확인
 *  5) variables.gradle 의 compileSdkVersion/targetSdkVersion = 37, minSdkVersion = 26 확인·보정
 *  6) app/build.gradle 의 versionCode / versionName 갱신 (package.json)
 *  7) GitHub Secrets(ANDROID_KEYSTORE_*)가 있으면 업로드 키스토어 복원 +
 *     android/keystore.properties 작성 + release 서명 설정 주입
 *
 * 환경변수
 *   BUILD_TYPE=auto|debug|release   (workflow_dispatch 입력, 기본 auto)
 *   ANDROID_KEYSTORE_BASE64, ANDROID_KEYSTORE_PASSWORD, ANDROID_KEY_ALIAS, ANDROID_KEY_PASSWORD
 * 출력: GITHUB_OUTPUT 에 build=release|debug / signing=release|none / admob_app_id=...
 * ---------------------------------------------------------------------- */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ANDROID = path.join(ROOT, 'android');
const APP = path.join(ANDROID, 'app');
const MAIN = path.join(APP, 'src', 'main');

const TEST_APP_ID = 'ca-app-pub-3940256099942544~3347511713';
const APP_ID_RE = /^ca-app-pub-\d{16}~\d{10}$/;
const UNIT_RE = /^ca-app-pub-\d{16}\/\d{10}$/;
const REQUIRED_SDK = { compile: 37, target: 37, min: 26 };
const REQUIRED_PERMISSIONS = [
  'android.permission.INTERNET',
  'android.permission.ACCESS_NETWORK_STATE',
  'android.permission.ACCESS_FINE_LOCATION',
  'android.permission.ACCESS_COARSE_LOCATION',
];
const OPTIONAL_FEATURES = ['android.hardware.location.gps', 'android.hardware.location'];

const BUILD_TYPE = (process.env.BUILD_TYPE || 'auto').trim().toLowerCase();
const KEY_ENV = {
  base64: (process.env.ANDROID_KEYSTORE_BASE64 || '').trim(),
  storePassword: process.env.ANDROID_KEYSTORE_PASSWORD || '',
  keyAlias: (process.env.ANDROID_KEY_ALIAS || '').trim(),
  keyPassword: process.env.ANDROID_KEY_PASSWORD || '',
};
const hasKeys = !!(KEY_ENV.base64 && KEY_ENV.storePassword && KEY_ENV.keyAlias && KEY_ENV.keyPassword);

const log = (...a) => console.log('[configure-android]', ...a);
const fail = (msg) => {
  console.error('[configure-android] ERROR:', msg);
  process.exit(1);
};

function read(p) {
  return fs.readFileSync(p, 'utf8');
}
function write(p, s) {
  fs.writeFileSync(p, s, 'utf8');
}
function mustExist(p, what) {
  if (!fs.existsSync(p)) fail(`${what} 파일이 없습니다: ${path.relative(ROOT, p)} (npx cap add/sync android 를 먼저 실행하세요)`);
}

/* ── 0. 빌드 모드 결정 ───────────────────────────────────────────────── */
let buildMode;
if (BUILD_TYPE === 'debug') buildMode = 'debug';
else if (BUILD_TYPE === 'release') {
  if (!hasKeys) {
    fail('BUILD_TYPE=release 인데 GitHub Secrets(ANDROID_KEYSTORE_BASE64 / ANDROID_KEYSTORE_PASSWORD / ANDROID_KEY_ALIAS / ANDROID_KEY_PASSWORD)가 없습니다.');
  }
  buildMode = 'release';
} else {
  buildMode = hasKeys ? 'release' : 'debug';
}
const useSigning = buildMode === 'release';

/* ── 1. www/config.js + capacitor.config.json 읽기 ───────────────────── */
const webConfigSrc = read(path.join(ROOT, 'www', 'config.js'));
const sandbox = { window: {} };
vm.runInNewContext(webConfigSrc, sandbox, { filename: 'www/config.js' });
const webCfg = sandbox.window.FURATTO_APP_CONFIG || {};
const admob = webCfg.admob || {};
const capCfg = JSON.parse(read(path.join(ROOT, 'capacitor.config.json')));
const pkg = JSON.parse(read(path.join(ROOT, 'package.json')));

if (!capCfg.appId || !/^[a-zA-Z][a-zA-Z0-9_]*(\.[a-zA-Z][a-zA-Z0-9_]*)+$/.test(capCfg.appId)) {
  fail(`capacitor.config.json 의 appId 가 올바르지 않습니다: ${capCfg.appId}`);
}

const rawAppId = typeof admob.appId === 'string' ? admob.appId.trim() : '';
let manifestAppId;
if (APP_ID_RE.test(rawAppId)) {
  manifestAppId = rawAppId;
  log(`AdMob 앱 ID: ${manifestAppId} (config.js 값 그대로 사용)`);
} else {
  manifestAppId = TEST_APP_ID;
  log(`AdMob 앱 ID: config.js 값이 아직 자리표시(${rawAppId || '없음'}) → Google 공식 테스트 앱 ID 사용 (${TEST_APP_ID})`);
}

/* 광고 단위 형식 확인 (경고만) */
for (const key of ['bannerUnitId', 'interstitialUnitId']) {
  const v = typeof admob[key] === 'string' ? admob[key].trim() : '';
  if (!UNIT_RE.test(v)) log(`주의: admob.${key} 가 비었거나 형식이 아닙니다 → 브리지가 Google 테스트 ID로 대체합니다.`);
  else if (v.startsWith('ca-app-pub-3940256099942544/')) log(`admob.${key} = Google 테스트 광고 단위 (${v})`);
}
if (admob.testMode !== false) log('주의: admob.testMode 가 false 가 아닙니다 → 앱에서 실제 광고 요청이 꺼집니다.');
if (admob.enabled === false) log('주의: admob.enabled 가 false 입니다 → 앱에서 광고가 전혀 나오지 않습니다.');

/* ── 2. AndroidManifest.xml ─────────────────────────────────────────── */
const manifestPath = path.join(MAIN, 'AndroidManifest.xml');
mustExist(manifestPath, 'AndroidManifest.xml');
let manifest = read(manifestPath);

if (/<application\b/.test(manifest) === false) fail('AndroidManifest.xml 에 <application> 태그가 없습니다.');

if (!manifest.includes('com.google.android.gms.ads.APPLICATION_ID')) {
  const meta =
    `\n        <!-- AdMob 앱 ID (빌드 때 scripts/configure-android.mjs 가 자동 주입) -->\n` +
    `        <meta-data\n` +
    `            android:name="com.google.android.gms.ads.APPLICATION_ID"\n` +
    `            android:value="@string/admob_app_id" />`;
  manifest = manifest.replace(/(<application\b[^>]*>)/, `$1${meta}`);
  log('AndroidManifest.xml: APPLICATION_ID 메타데이터 추가');
} else {
  log('AndroidManifest.xml: APPLICATION_ID 메타데이터 이미 있음');
}

for (const perm of REQUIRED_PERMISSIONS) {
  if (manifest.includes(perm)) continue;
  manifest = manifest.replace(/<\/manifest>\s*$/, `    <uses-permission android:name="${perm}" />\n</manifest>\n`);
  log(`AndroidManifest.xml: ${perm} 권한 추가`);
}

/* GPS 가 없는 Wi-Fi 전용 태블릿에서도 설치되도록 위치 하드웨어는 '필수 아님'으로 */
for (const feat of OPTIONAL_FEATURES) {
  if (manifest.includes(`android:name="${feat}"`)) continue;
  manifest = manifest.replace(
    /<\/manifest>\s*$/,
    `    <uses-feature android:name="${feat}" android:required="false" />\n</manifest>\n`
  );
  log(`AndroidManifest.xml: ${feat} (required=false) 추가`);
}
write(manifestPath, manifest);

/* ── 3. strings.xml ─────────────────────────────────────────────────── */
const stringsPath = path.join(MAIN, 'res', 'values', 'strings.xml');
mustExist(stringsPath, 'strings.xml');
let strings = read(stringsPath);

if (/name="admob_app_id"/.test(strings)) {
  strings = strings.replace(
    /(<string name="admob_app_id">)[^<]*(<\/string>)/,
    `$1${manifestAppId}$2`
  );
} else {
  strings = strings.replace(
    /(\s*)<\/resources>/,
    `$1    <string name="admob_app_id">${manifestAppId}</string>\n</resources>`
  );
  log('strings.xml: admob_app_id 추가');
}

const wantName = String(capCfg.appName || 'Furatto Korea Food Map');
function setString(xml, key, value) {
  const re = new RegExp(`<string name="${key}">[^<]*</string>`);
  if (re.test(xml)) return xml.replace(re, `<string name="${key}">${value}</string>`);
  return xml.replace(/<\/resources>/, `    <string name="${key}">${value}</string>\n</resources>`);
}
if (!strings.includes(`<string name="app_name">${wantName}</string>`)) {
  strings = setString(strings, 'app_name', wantName);
  log(`strings.xml: app_name → ${wantName}`);
}
if (!strings.includes(`<string name="title_activity_main">${wantName}</string>`)) {
  strings = setString(strings, 'title_activity_main', wantName);
  log(`strings.xml: title_activity_main → ${wantName}`);
}
write(stringsPath, strings);

/* ── 4. variables.gradle (SDK 레벨 확인·보정) ───────────────────────── */
const varsPath = path.join(ANDROID, 'variables.gradle');
mustExist(varsPath, 'variables.gradle');
let vars = read(varsPath);
const varChecks = [
  ['compileSdkVersion', REQUIRED_SDK.compile],
  ['targetSdkVersion', REQUIRED_SDK.target],
  ['minSdkVersion', REQUIRED_SDK.min],
];
for (const [key, want] of varChecks) {
  const re = new RegExp(`(${key}\\s*=\\s*)(\\d+)`);
  const m = vars.match(re);
  if (!m) fail(`variables.gradle 에서 ${key} 를 찾지 못했습니다.`);
  if (Number(m[2]) !== want) {
    vars = vars.replace(re, `$1${want}`);
    log(`variables.gradle: ${key} ${m[2]} → ${want}`);
  } else {
    log(`variables.gradle: ${key} = ${want} 확인`);
  }
}
write(varsPath, vars);

/* ── 5. app/build.gradle (applicationId 확인·버전·R8·서명 설정) ───────── */
const buildGradlePath = path.join(APP, 'build.gradle');
mustExist(buildGradlePath, 'app/build.gradle');
let gradle = read(buildGradlePath);

const idMatch = gradle.match(/applicationId\s+["']([^"']+)["']/);
if (!idMatch) fail('app/build.gradle 에서 applicationId 를 찾지 못했습니다.');
if (idMatch[1] !== capCfg.appId) {
  gradle = gradle.replace(/(applicationId\s+["'])[^"']+(["'])/, `$1${capCfg.appId}$2`);
  log(`app/build.gradle: applicationId ${idMatch[1]} → ${capCfg.appId}`);
} else {
  log(`app/build.gradle: applicationId = ${capCfg.appId} 확인`);
}

const versionName = String(pkg.version || '1.0.0');
const versionCode = Number.parseInt(pkg.androidVersionCode ?? 1, 10) || 1;
gradle = gradle.replace(/versionCode\s+\d+/, `versionCode ${versionCode}`);
gradle = gradle.replace(/versionName\s+"[^"]*"/, `versionName "${versionName}"`);

// release 난독화(R8)는 끈다 — Capacitor 9 + AdMob Next-Gen SDK 의 리플렉션 코드로
// 인한 런타임 이슈를 피하고, 앱이 작아 용량 이득도 크지 않다.
if (/buildTypes\s*\{[\s\S]*?release\s*\{[\s\S]*?minifyEnabled\s+(?:true|false)/.test(gradle)) {
  gradle = gradle.replace(/(buildTypes\s*\{[\s\S]*?release\s*\{[\s\S]*?minifyEnabled\s+)(?:true|false)/, '$1false');
  log('app/build.gradle: release minifyEnabled = false');
}

if (useSigning) {
  /* 키스토어 복원: android/upload-keystore.jks (gitignore 대상, CI 러너에서만 존재) */
  const keystoreFile = path.join(ANDROID, 'upload-keystore.jks');
  let bytes;
  try {
    bytes = Buffer.from(KEY_ENV.base64.replace(/\s+/g, ''), 'base64');
  } catch (e) {
    fail('ANDROID_KEYSTORE_BASE64 디코딩 실패: ' + e.message);
  }
  if (!bytes || bytes.length < 100) fail('ANDROID_KEYSTORE_BASE64 가 비었거나 너무 작습니다.');
  fs.writeFileSync(keystoreFile, bytes, { mode: 0o600 });
  log(`업로드 키스토어 복원: android/upload-keystore.jks (${bytes.length} bytes)`);

  /* android/keystore.properties (storeFile 은 app 모듈 기준 상대경로) */
  const props = [
    'storeFile=../upload-keystore.jks',
    `storePassword=${KEY_ENV.storePassword}`,
    `keyAlias=${KEY_ENV.keyAlias}`,
    `keyPassword=${KEY_ENV.keyPassword}`,
    '',
  ].join('\n');
  fs.writeFileSync(path.join(ANDROID, 'keystore.properties'), props, { mode: 0o600 });

  if (!gradle.includes('keystorePropertiesFile')) {
    const loadBlock =
      `\n// ── 업로드 키스토어 서명 (GitHub Secrets → configure-android.mjs 가 주입) ──\n` +
      `def keystoreProperties = new Properties()\n` +
      `def keystorePropertiesFile = rootProject.file("keystore.properties")\n` +
      `if (keystorePropertiesFile.exists()) {\n` +
      `    keystorePropertiesFile.withInputStream { keystoreProperties.load(it) }\n` +
      `}\n`;
    if (!/apply plugin: 'com\.android\.application'\n/.test(gradle)) fail("app/build.gradle 에서 apply plugin 줄을 찾지 못했습니다.");
    gradle = gradle.replace(/(apply plugin: 'com\.android\.application'\n)/, `$1${loadBlock}`);
  }

  if (!gradle.includes('signingConfigs')) {
    const signingBlock =
      `    signingConfigs {\n` +
      `        release {\n` +
      `            storeFile file(keystoreProperties['storeFile'])\n` +
      `            storePassword keystoreProperties['storePassword']\n` +
      `            keyAlias keystoreProperties['keyAlias']\n` +
      `            keyPassword keystoreProperties['keyPassword']\n` +
      `        }\n` +
      `    }\n`;
    if (!/android \{\n/.test(gradle)) fail("app/build.gradle 에서 android { 블록을 찾지 못했습니다.");
    gradle = gradle.replace(/android \{\n/, `android {\n${signingBlock}`);
  }

  if (!/signingConfig\s+signingConfigs\.release/.test(gradle)) {
    const btRelease = /(buildTypes\s*\{\s*\n\s*release\s*\{\n)/;
    if (!btRelease.test(gradle)) fail("app/build.gradle 에서 buildTypes > release 블록을 찾지 못했습니다.");
    gradle = gradle.replace(btRelease, `$1            signingConfig signingConfigs.release\n`);
  }
  log('app/build.gradle: release 서명 설정(signingConfigs.release) 주입 완료');
}

write(buildGradlePath, gradle);

/* gradlew 실행 권한 */
const gradlew = path.join(ANDROID, 'gradlew');
if (fs.existsSync(gradlew)) fs.chmodSync(gradlew, 0o755);

/* ── 6. 요약 출력 ───────────────────────────────────────────────────── */
const info = {
  buildMode,
  signing: useSigning ? 'release' : 'none',
  applicationId: capCfg.appId,
  appName: wantName,
  versionName,
  versionCode,
  admobAppId: manifestAppId,
  admobAppIdSource: manifestAppId === rawAppId ? 'www/config.js' : 'Google 테스트 앱 ID (placeholder 대체)',
  permissions: REQUIRED_PERMISSIONS,
  compileSdk: REQUIRED_SDK.compile,
  targetSdk: REQUIRED_SDK.target,
  minSdk: REQUIRED_SDK.min,
};
fs.writeFileSync(path.join(ANDROID, 'build-info.json'), JSON.stringify(info, null, 2) + '\n', 'utf8');

const outFile = process.env.GITHUB_OUTPUT;
if (outFile) {
  fs.appendFileSync(
    outFile,
    [
      `build=${buildMode}`,
      `signing=${useSigning ? 'release' : 'none'}`,
      `admob_app_id=${manifestAppId}`,
      `version_name=${versionName}`,
      `version_code=${versionCode}`,
      '',
    ].join('\n'),
    'utf8'
  );
}
log('완료:', JSON.stringify(info));
