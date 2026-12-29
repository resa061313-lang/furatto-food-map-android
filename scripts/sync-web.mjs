#!/usr/bin/env node
/* scripts/sync-web.mjs
 * ----------------------------------------------------------------------
 * 맛집 지도 웹 자산(mini-apps/korea-gourmet-map-jp/)을 이 Android 프로젝트의
 * www/ 로 가져온다. (지도가 업데이트된 뒤 `npm run sync:web` 한 번!)
 *
 *   · www/index.html  ← 원본 index.html + AdMob 설정/브리지 꼬리표(아래 NATIVE_BLOCK)
 *   · www/photos/*.jpg ← 원본 photos/ 그대로 복사 (개수 검증)
 *   · www/config.js, www/native-bridge.js 는 건드리지 않는다.
 *
 * 사용법
 *   node scripts/sync-web.mjs                 (기본: ../../../mini-apps/korea-gourmet-map-jp)
 *   node scripts/sync-web.mjs --src <폴더>
 * ---------------------------------------------------------------------- */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const WWW = path.join(ROOT, 'www');

const argSrc = process.argv.indexOf('--src');
const SRC = argSrc > -1 && process.argv[argSrc + 1]
  ? path.resolve(process.argv[argSrc + 1])
  : path.resolve(ROOT, '..', '..', '..', 'mini-apps', 'korea-gourmet-map-jp');

const START = '<!-- FURATTO-NATIVE:START — scripts/sync-web.mjs 자동 주입 (원본: mini-apps/korea-gourmet-map-jp/index.html) -->';
const END = '<!-- FURATTO-NATIVE:END -->';

/* www/index.html 맨 아래에 붙는 꼬리표:
 *  - AdMob 하단 배너가 화면 아래를 차지할 때, 맨 아래 여백과 상세 시트 하단 버튼을
 *    배너 높이(--native-banner-h, native-bridge.js 가 실측)만큼 위로 올린다.
 *  - config.js(광고 설정) → native-bridge.js(AdMob 브리지) 순서로 로드 */
const NATIVE_BLOCK = [
  START,
  '<style id="furatto-native-css">',
  'body.native-banner .wrap{padding-bottom:calc(30px + env(safe-area-inset-bottom) + var(--native-banner-h, 56px))}',
  'body.native-banner .sheet{bottom:var(--native-banner-h, 56px);max-height:calc(92vh - var(--native-banner-h, 56px));max-height:calc(96dvh - var(--native-banner-h, 56px))}',
  'body.native-banner .sheetfoot{padding-bottom:calc(12px + env(safe-area-inset-bottom))}',
  '</style>',
  '<script src="config.js"></script>',
  '<script src="native-bridge.js"></script>',
  END,
].join('\n');

const log = (...a) => console.log('[sync-web]', ...a);
const fail = (msg) => {
  console.error('[sync-web] ERROR:', msg);
  process.exit(1);
};

const srcIndex = path.join(SRC, 'index.html');
const srcPhotos = path.join(SRC, 'photos');
if (!fs.existsSync(srcIndex)) fail(`원본 index.html 이 없습니다: ${srcIndex}`);
if (!fs.existsSync(srcPhotos)) fail(`원본 photos/ 폴더가 없습니다: ${srcPhotos}`);

/* ── 1. index.html + 꼬리표 ──────────────────────────────────────────── */
let html = fs.readFileSync(srcIndex, 'utf8');
// GitHub Pages 를 가리키는 절대 사진 URL 을 앱 내장 상대경로로 바꾼다(오프라인 동작).
html = html.replace(/https:\/\/resa061313-lang\.github\.io\/korea-gourmet-map\/photos\//g, 'photos/');
// 원본에 이미 꼬리표가 들어 있으면 걷어 내고 다시 붙인다(중복 방지).
html = html.replace(new RegExp(`\\n?${escapeRe(START)}[\\s\\S]*?${escapeRe(END)}\\n?`), '\n');
if (!html.includes('</body>')) fail('원본 index.html 에 </body> 가 없습니다.');
html = html.replace(/<\/body>\s*<\/html>\s*$/i, `${NATIVE_BLOCK}\n</body>\n</html>\n`);
if (!html.includes(START)) fail('꼬리표 주입 실패');
fs.mkdirSync(WWW, { recursive: true });
fs.writeFileSync(path.join(WWW, 'index.html'), html, 'utf8');
log(`www/index.html ← ${path.relative(ROOT, srcIndex)} (${html.length.toLocaleString()} bytes, 꼬리표 1개)`);

/* ── 2. photos/ 그대로 복사 ─────────────────────────────────────────── */
const dstPhotos = path.join(WWW, 'photos');
fs.mkdirSync(dstPhotos, { recursive: true });
// 원본 photos/ 에 없는 사진(s16 이후 추가분)은 GitHub Pages 저장소의 photos/ 에서 가져온다.
const extraPhotos = path.resolve(ROOT, '..', 'korea-gourmet-map', 'photos');
const photoMap = new Map();
for (const dir of [srcPhotos, extraPhotos]) {
  if (!fs.existsSync(dir)) continue;
  for (const f of fs.readdirSync(dir)) {
    if (/\.(jpe?g|png|webp)$/i.test(f) && !photoMap.has(f)) photoMap.set(f, path.join(dir, f));
  }
}
const srcFiles = [...photoMap.keys()].sort();
const srcSet = new Set(srcFiles);
let removed = 0;
for (const f of fs.readdirSync(dstPhotos)) {
  if (!srcSet.has(f)) {
    fs.rmSync(path.join(dstPhotos, f), { force: true });
    removed++;
  }
}
let copied = 0;
for (const f of srcFiles) {
  fs.copyFileSync(photoMap.get(f), path.join(dstPhotos, f));
  copied++;
}
log(`www/photos/ ← ${copied}장 복사${removed ? ` (원본에 없는 ${removed}개 삭제)` : ''}`);
if (copied === 0) fail('photos/ 가 비어 있습니다.');

/* ── 3. 확인 ────────────────────────────────────────────────────────── */
for (const need of ['config.js', 'native-bridge.js']) {
  if (!fs.existsSync(path.join(WWW, need))) log(`주의: www/${need} 가 아직 없습니다 → npm run build:bridge 로 만드세요.`);
}
log('완료:', `index.html 1개 + photos ${copied}장 → www/`);

function escapeRe(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
