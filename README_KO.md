# Furatto Korea Food Map — Android(.aab) 자동 빌드 저장소

> 이 저장소를 GitHub에 올리면 **GitHub Actions가 매번 새로 Android 프로젝트를 만들어**
> Google Play Console에 올릴 수 있는 `.aab` 파일을 자동으로 뽑아 줍니다.
> (노트북에 Android Studio를 설치하지 않아도 됩니다.)

- 앱 이름: **Furatto Korea Food Map** (일본어 `ふらっと韓国グルメマップ`)
- 패키지명 (`applicationId`): **`com.yullin.furattomap`**
- 내용: 한국 7도시 맛집 **185곳** 지도 (서울 45·부산 45·제주 25·경주 12·전주 22·대구 23·여수 13) · `日本語 / 한국어 / EN` 3개국어 · 사진 185장 · GPS 내 주변
- 버전: `1.0.1` (versionCode `2`)
- SDK: compileSdk/targetSdk **37** · minSdk **26** (Capacitor 9 요구 사항 · Google Play 2026 기준)
- 광고: Google AdMob (`@capacitor-community/admob` 9.1.2) — 하단 배너(고정) + 전면(원할 때 호출)
- 권한: 인터넷 · 네트워크 상태 · **정확한/대략적 위치(GPS '내 주변' 기능)** — 빌드 때 자동 주입
- 빌드 도구: Node 24 · JDK 21 · Gradle 9.8.2 · AGP 9.4.1

---

## 사람이 할 일은 딱 3단계예요

### ① GitHub에 빈 저장소 만들기
1. https://github.com/new 열기
2. Repository name: **`furatto-food-map-android`**
3. Public / Private 아무거나 선택 → **Create repository** (README, .gitignore, license 는 추가하지 말고 비워 두기)
4. "만들었어"라고 말하면 → 키키가 이 폴더를 그 저장소에 올려 줍니다. 올라가면 **Actions** 탭에서 빌드가 자동으로 시작돼요.

> 저장소를 만들면 이름(정확히 `furatto-food-map-android`)만 알려 주세요.
> 키키가 연결된 GitHub 계정(`resa061313-lang`)에 push 하고, 빌드 결과까지 확인합니다.

### ② AdMob 앱 등록 + 광고 단위 2개 만들기
1. https://admob.google.com → **앱** → **앱 추가**
   - 플랫폼 **Android** → "Google Play에 등재되어 있습니까?" → **아니요** → 앱 이름 **`Furatto Korea Food Map`**
2. 앱을 만들면 나오는 **앱 ID** (`ca-app-pub-9965492138369057~` 로 시작, 물결표 `~`) 를 복사
3. **광고 단위** 만들기 (형식 `ca-app-pub-9965492138369057/…`, 슬래시 `/`)

| # | AdMob 광고 단위 종류 | 추천 이름 | 앱에서 나오는 자리 |
|---|---|---|---|
| ① | **배너** | `메인_하단배너` | 화면 맨 아래 고정 (적응형 배너, 항상 보임) |
| ② | **전면 광고** (선택) | `지도_전면` | 지금은 자동으로 뜨는 곳 없음 — `window.FurattoAds.showInterstitial()` 을 부를 때만 |

4. 받은 ID 3개를 키키에게 보내거나, **`www/config.js` 의 "①~③ 교체" 3줄**에 직접 붙여넣기

```js
admob: {
  testMode: false,
  appId:               'ca-app-pub-9965492138369057~<앱 ID 10자리>',   // ① 물결 ~
  bannerUnitId:        'ca-app-pub-9965492138369057/<배너 10자리>',     // ② 슬래시 /
  interstitialUnitId:  'ca-app-pub-9965492138369057/<전면 10자리>',     // ③ 슬래시 /
}
```

> **지금 들어 있는 값은 전부 Google 공식 "테스트 광고 ID"** 예요.
> 그래서 지금 빌드해도 **테스트 광고만** 나오고, 내 AdMob 계정에는 아무 영향이 없어요. (계정 정지 위험 0)
> 위 3줄만 실제 ID로 바꾸면 다음 빌드부터 진짜 광고가 나옵니다.
> 앱 ID(①)는 빌드할 때 `AndroidManifest.xml` 에 자동으로 들어가요. **따로 고칠 파일은 없어요.**

### ③ GitHub Actions에서 `.aab` 내려받기
1. 저장소 → **Actions** 탭 → **build-aab** → **Run workflow** → 초록색 **Run workflow**
2. 3~6분쯤 기다리면 초록 체크 ✅
3. 그 실행 화면 맨 아래 **Artifacts** 에서 내려받기

| 상황 | Artifacts 이름 | 들어 있는 파일 | 쓰는 곳 |
|---|---|---|---|
| 키스토어 Secrets **없음** (지금) | `furatto-debug-apk-aab` | `app-debug.apk` + `app-debug.aab` | 테스트 폰에 설치해 확인 |
| 키스토어 Secrets **있음** | `furatto-release-aab` | **`app-release.aab`** | **Google Play Console 업로드** |

> 정식 서명된 `app-release.aab` 를 받으려면 저장소 → Settings → Secrets and variables → Actions 에
> 아래 4개를 넣어야 해요. (업로드 키스토어 만드는 것도 키키가 도와줄게요.)
>
> | Secret 이름 | 값 |
> |---|---|
> | `ANDROID_KEYSTORE_BASE64` | 업로드 키스토어 파일을 `base64 -w0` 한 문자열 |
> | `ANDROID_KEYSTORE_PASSWORD` | 키스토어 비밀번호 |
> | `ANDROID_KEY_ALIAS` | 키 별칭 (예: `furatto`) |
> | `ANDROID_KEY_PASSWORD` | 키 비밀번호 |

---

## ⚠️ 꼭 지켜 주세요
- **실제 광고 ID로 바꾼 뒤에는 절대 본인이 그 광고를 누르지 마세요.** (무효 트래픽으로 AdMob 계정 정지 위험)
  - 테스트할 때는 지금처럼 **Google 테스트 광고 ID** 그대로 두거나, AdMob 콘솔에 **테스트 기기**를 등록하세요.
- 첫 업로드 후에는 패키지명(`com.yullin.furattomap`)을 바꿀 수 없어요. 올리기 전에 꼭 확인!
- 키스토어 파일·비밀번호는 **저장소에 커밋 금지** (이 저장소의 `.gitignore` 가 막고 있어요). GitHub Secrets 로만 전달하세요.
- 광고가 안 나오면: ① `www/config.js` 의 `testMode` 가 `false` 인지 ② 새 광고 단위는 노출까지 몇 시간 ③ 앱 ID는 `~`, 광고 단위는 `/` 인지 확인.
- 위치 권한은 지도 화면의 **`現在地`**(GPS) 버튼을 처음 누를 때 안드로이드가 물어봐요. (거부해도 지도·목록은 그대로 동작)
- **Google Play 등록 때 따로 필요한 것** (아직 없음 → 다음 단계):
  - 개인정보처리방침 URL (광고 SDK·위치 권한을 쓰는 앱은 Play Console 등록 시 **필수** — 공개 웹페이지로 하나 만들어 올려야 해요)
  - 스토어 스크린샷(최소 2장) · 짧은 설명 · 기능 그래픽(1024×500)
  - 앱 아이콘 512×512 는 이미 있어요 → `assets/icon.png`

---

## 저장소 구조 (참고)

```
furatto-food-map-android/
├─ www/                    ← 앱 화면 (Capacitor webDir)
│  ├─ index.html           ← ふらっと韓国グルメマップ 185곳 (mini-apps/korea-gourmet-map-jp + 꼬리표)
│  ├─ photos/*.jpg         ← 맛집 사진 185장
│  ├─ config.js            ← AdMob 설정 (ID 3개는 여기서만 바꾸면 됨)
│  └─ native-bridge.js     ← AdMob 브리지 (src/bridge.ts 를 esbuild 로 번들한 결과)
├─ assets/icon.png         ← 런처 아이콘 원본 512×512 (파스텔 핑크·스카이 도시락 + 핀 배지)
├─ src/bridge.ts           ← AdMob 네이티브 브리지 소스 (esbuild 로 www/native-bridge.js 로 번들)
├─ scripts/configure-android.mjs ← 매니페스트·strings.xml·권한·SDK·버전·서명 자동 설정
├─ scripts/sync-web.mjs    ← 지도 웹 자산(mini-apps/korea-gourmet-map-jp) → www/ 복사 + 꼬리표 주입
├─ scripts/make_icon.py    ← assets/icon.png 생성 스크립트 (pillow, numpy)
├─ capacitor.config.json   ← appId com.yullin.furattomap · appName Furatto Korea Food Map · webDir www
├─ package.json            ← Capacitor 9.2.1 · admob 9.1.2 · esbuild · @capacitor/assets (버전 고정)
├─ package-lock.json
└─ .github/workflows/build-aab.yml ← 자동 빌드 (push to main / 수동 실행)
```

> `android/` 폴더는 **커밋하지 않습니다.** Actions가 매 빌드마다 `npx cap add android` 로 새로 만들어요.

## 빌드가 하는 일 (순서)
1. Node 24 · JDK 21 · Android SDK 설치 + `platforms;android-37.0` · `build-tools;37.0.0`
2. `npm ci` → 웹 자산 확인(index.html · config.js · photos) → `npm run build:bridge` (`src/bridge.ts` → `www/native-bridge.js`)
3. `npx cap add android` → `npx capacitor-assets generate --android` (아이콘·스플래시) → `npx cap sync android` (웹 자산·플러그인 복사)
4. `node scripts/configure-android.mjs`
   - `www/config.js` 의 AdMob 앱 ID를 읽어 `AndroidManifest.xml` 의 `com.google.android.gms.ads.APPLICATION_ID` 메타데이터 + `strings.xml` 에 `admob_app_id` 주입
     (자리표시 `~TEST_APP_ID` 이면 Google 공식 테스트 앱 ID `ca-app-pub-3940256099942544~3347511713` 사용)
   - 권한 주입: `INTERNET` · `ACCESS_NETWORK_STATE` · `ACCESS_FINE_LOCATION` · `ACCESS_COARSE_LOCATION`
     + `<uses-feature android:hardware.location.gps required="false">` (GPS 없는 태블릿에도 설치되게)
   - 앱 이름(`app_name` · `title_activity_main`) · applicationId 확인
   - `variables.gradle` compileSdk/targetSdk 37 · minSdk 26 확인
   - `versionCode` / `versionName` (`package.json` 의 `version`, `androidVersionCode`)
   - Secrets 가 있으면 키스토어 복원 + `signingConfigs.release` 주입
5. Secrets 있음 → `./gradlew bundleRelease` → `app-release.aab` 업로드
   Secrets 없음 → `./gradlew assembleDebug bundleDebug` → `app-debug.apk` + `app-debug.aab` 업로드

## 지도 내용을 업데이트했을 때
1. `mini-apps/korea-gourmet-map-jp/` 가 새 버전이 되면 이 폴더에서:
   ```bash
   npm run sync:web      # index.html + photos/ 복사 + AdMob 꼬리표 다시 주입
   npm run build:bridge  # src/bridge.ts 를 바꿨을 때만
   ```
2. 바뀐 `www/` 를 commit → push 하면 Actions가 새 `.aab` 를 만들어요.

## 버전 올리는 법 (다음 업데이트 때)
- `package.json` 의 `"version": "1.0.1"` 로 바꾸고 `"androidVersionCode": 2` 로 +1 (versionCode 는 **꼭 숫자 증가**)
- push 하면 새 `.aab` 가 나와요.
