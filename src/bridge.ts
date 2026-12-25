/* src/bridge.ts — AdMob 네이티브 브리지 (소스)
 * ------------------------------------------------------------------
 * 빌드 때 `npm run build:bridge` (esbuild) 가 이 파일을 번들해서
 * www/native-bridge.js 로 내보냅니다. (index.html 이 config.js 다음에 로드)
 *
 * 동작:
 *   · www/config.js 의 admob.enabled 가 true 이고 testMode 가 false 일 때만 켜진다.
 *   · UMP 동의 → AdMob.initialize() → ① 하단 적응형 배너(고정)
 *     → ② 전면 광고(window.FurattoAds.showInterstitial) 는 앱이 부를 때만.
 *   · 광고 단위 ID가 형식에 맞지 않으면(placeholder 등) Google 공식 테스트 ID로 대체.
 *   · 브라우저 미리보기(웹)에서는 아무 것도 하지 않는다.
 * ------------------------------------------------------------------ */
import { Capacitor } from '@capacitor/core';
import {
  AdMob,
  AdmobConsentStatus,
  BannerAdPluginEvents,
  BannerAdPosition,
  BannerAdSize,
} from '@capacitor-community/admob';

interface FurattoAdConfig {
  enabled?: boolean;
  testMode?: boolean;
  appId?: string;
  bannerUnitId?: string;
  interstitialUnitId?: string;
}

const GLOBAL = window as any;
const CFG = GLOBAL.FURATTO_APP_CONFIG || {};
const AD: FurattoAdConfig = CFG.admob || {};

/* Google 공식 Android 테스트 광고 단위 ID (developers.google.com/admob/android/test-ads) */
const TEST_UNITS = {
  banner: 'ca-app-pub-3940256099942544/6300978111',
  interstitial: 'ca-app-pub-3940256099942544/1033173712',
};

const AD_UNIT_RE = /^ca-app-pub-\d{16}\/\d{10}$/;
const DEFAULT_BANNER_H = 56; // 측정 전 임시 높이(dp = WebView CSS px)

function isAdUnit(id: unknown): id is string {
  return typeof id === 'string' && AD_UNIT_RE.test(id.trim());
}

function pickUnit(id: unknown, fallback: string): string {
  return isAdUnit(id) ? id.trim() : fallback;
}

/* 하단 배너 높이(dp)를 CSS 변수 --native-banner-h 에 반영
 * → index.html 의 주입 CSS 가 .wrap / .sheetfoot 여백을 그만큼 올린다 */
function applyBannerHeight(size: { height?: number } | null | undefined): void {
  const h = size && typeof size.height === 'number' && size.height > 0 ? Math.round(size.height) : DEFAULT_BANNER_H;
  document.documentElement.style.setProperty('--native-banner-h', `${h}px`);
}

async function requestConsent(): Promise<boolean> {
  try {
    let info = await AdMob.requestConsentInfo();
    if (info.isConsentFormAvailable && info.status === AdmobConsentStatus.REQUIRED) {
      info = await AdMob.showConsentForm();
    }
    // 동의 전에는 광고 요청 금지
    return info.canRequestAds !== false;
  } catch (err) {
    console.warn('[AdMob] 동의 정보 확인 실패 — 광고를 건너뜁니다.', err);
    return false;
  }
}

async function start(): Promise<void> {
  if (AD.enabled === false || AD.testMode !== false) return; // 끔/미리보기 모드면 아무 것도 안 함
  if (!Capacitor.isNativePlatform()) return;                // 브라우저 미리보기에서는 동작 안 함

  const canRequestAds = await requestConsent();
  if (!canRequestAds) return;

  await AdMob.initialize();

  const bannerUnit = pickUnit(AD.bannerUnitId, TEST_UNITS.banner);
  const interstitialUnit = pickUnit(AD.interstitialUnitId, TEST_UNITS.interstitial);

  /* ① 화면 맨 아래 고정 적응형 배너 */
  applyBannerHeight(null);
  try {
    try {
      await AdMob.addListener(BannerAdPluginEvents.SizeChanged, (size) => applyBannerHeight(size));
    } catch (err) {
      console.warn('[AdMob] 배너 크기 리스너 연결 실패', err);
    }
    await AdMob.showBanner({
      adId: bannerUnit,
      adSize: BannerAdSize.ADAPTIVE_BANNER,
      position: BannerAdPosition.BOTTOM_CENTER,
      margin: 0,
      isTesting: false,
    });
    document.body.classList.add('native-banner'); // 하단 여백 CSS 켜기
    try {
      applyBannerHeight(await AdMob.getBannerSize());
    } catch (err) {
      console.warn('[AdMob] 배너 크기 읽기 실패 — 기본 높이를 유지합니다.', err);
    }
  } catch (err) {
    console.warn('[AdMob] 하단 배너 표시 실패', err);
  }

  /* ② 전면 광고 — 앱이 window.FurattoAds.showInterstitial() 을 부를 때만 */
  let preparedAt = 0;
  const FRESH_MS = 50 * 60 * 1000; // 준비된 전면 광고는 약 1시간 뒤 만료됨

  const prepareInterstitial = async (): Promise<boolean> => {
    try {
      await AdMob.prepareInterstitial({ adId: interstitialUnit, isTesting: false });
      preparedAt = Date.now();
      return true;
    } catch (err) {
      preparedAt = 0;
      console.warn('[AdMob] 전면 광고 준비 실패', err);
      return false;
    }
  };

  GLOBAL.FurattoAds = {
    /** 전면 광고 1회 표시 (원하는 곳에서만 호출 — 지금은 자동 호출하는 곳 없음) */
    async showInterstitial(): Promise<void> {
      try {
        if (!preparedAt || Date.now() - preparedAt > FRESH_MS) {
          if (!(await prepareInterstitial())) return;
        }
        await AdMob.showInterstitial();
      } catch (err) {
        console.warn('[AdMob] 전면 광고 표시 실패 — 새로 준비해 1회 재시도합니다.', err);
        if (await prepareInterstitial()) {
          try {
            await AdMob.showInterstitial();
          } catch (err2) {
            console.warn('[AdMob] 전면 광고 재시도 실패', err2);
          }
        }
      } finally {
        preparedAt = 0;
      }
    },
    /** 하단 배너 잠시 숨기기 / 다시 보이기 */
    async hideBanner(): Promise<void> {
      try {
        await AdMob.hideBanner();
      } catch (err) {
        console.warn('[AdMob] 배너 숨김 실패', err);
      }
    },
    async resumeBanner(): Promise<void> {
      try {
        await AdMob.resumeBanner();
      } catch (err) {
        console.warn('[AdMob] 배너 다시 표시 실패', err);
      }
    },
  };
}

function boot(): void {
  start().catch((err) => console.warn('[AdMob] 초기화 실패', err));
}

if (document.readyState === 'complete') boot();
else window.addEventListener('load', boot);
