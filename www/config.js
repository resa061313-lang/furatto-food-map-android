/* ──────────────────────────────────────────────────────────────
 * Furatto Korea Food Map · Google Play(Android WebView) 앱 설정
 * --------------------------------------------------------------
 * ★ 지금 값은 전부 **Google 공식 테스트 광고 ID** 입니다.
 *   → 테스트 중 광고를 눌러도 계정 정지 위험이 없습니다. (내 계정 광고 수익 0)
 *
 * ★ AdMob 콘솔(https://admob.google.com)에서
 *     앱 등록 1개 + 광고 단위 2개(배너·전면)를 만든 뒤
 *     아래 "① ~ ③ 교체" 3줄만 실제 ID로 바꾸면 됩니다.
 *     · 앱 ID       = ca-app-pub-9965492138369057~<10자리>   (물결 ~)
 *     · 광고 단위 ID = ca-app-pub-9965492138369057/<10자리>   (슬래시 /)
 *
 *   앱 ID(①)는 빌드 때 scripts/configure-android.mjs 가 읽어
 *   AndroidManifest.xml 의 com.google.android.gms.ads.APPLICATION_ID
 *   메타데이터(@string/admob_app_id)에 자동으로 넣습니다.
 *   → ID 3개는 **이 파일에서만** 바꾸면 됩니다. (매니페스트 직접 수정 불필요)
 *
 *   지금 appId 가 자리표시(~TEST_APP_ID)라 빌드는 Google 공식 테스트 앱 ID
 *   (ca-app-pub-3940256099942544~3347511713)를 대신 넣습니다.
 * ────────────────────────────────────────────────────────────── */
window.FURATTO_APP_CONFIG = {
  appId: 'com.yullin.furattomap',
  appVersion: '1.0.0',

  admob: {
    enabled: true,
    /* false = 실제 AdMob 요청(네이티브 브리지 동작 · 지금은 Google 테스트 광고가 뜸)
       true  = 광고 요청 없음 (웹 미리보기처럼 광고 자리 없이 그대로 동작) */
    testMode: false,

    /* ── ① 교체: AdMob 앱 ID (물결 ~) ──────────────────────────────
       AdMob 콘솔 > 앱 > Furatto Korea Food Map > 앱 설정 에서 확인
       지금은 자리표시 → 빌드 시 Google 테스트 앱 ID로 자동 대체됨 */
    appId: 'ca-app-pub-9965492138369057~TEST_APP_ID',

    /* ── ② 교체: 배너 광고 단위 (슬래시 /) — 화면 맨 아래 고정 (적응형 배너) ──
       기본값 = Google 공식 Android 테스트 배너 ID */
    bannerUnitId: 'ca-app-pub-3940256099942544/6300978111',

    /* ── ③ 교체: 전면 광고 단위 (슬래시 /) — 지금은 자동으로 뜨는 곳 없음 ──
       앱 안에서 window.FurattoAds.showInterstitial() 을 부를 때만 표시
       기본값 = Google 공식 Android 테스트 전면 ID */
    interstitialUnitId: 'ca-app-pub-3940256099942544/1033173712'
  }
};
