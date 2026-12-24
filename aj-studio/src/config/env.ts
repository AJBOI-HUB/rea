/**
 * Build-time configuration.
 *
 * Keys are read from `.env` by react-native-config and compiled into the app.
 * A mobile binary can never keep a secret: restrict the YouTube key by Android
 * package name + SHA-1 in Google Cloud and, for production, route requests
 * through AJ_PROXY_URL so the key stays on your server.
 *
 * The native config module is loaded lazily: reading it while this module is
 * being evaluated would crash the app on launch if the native side is missing.
 */

type ConfigMap = Record<string, unknown>;

let cachedConfig: ConfigMap | null | undefined;

function config(): ConfigMap {
  if (cachedConfig === undefined) {
    try {
      const mod = require('react-native-config') as {default?: ConfigMap} & ConfigMap;
      const resolved = mod?.default ?? mod;
      cachedConfig = resolved && typeof resolved === 'object' ? resolved : null;
    } catch {
      cachedConfig = null;
    }
  }
  return cachedConfig ?? {};
}

const read = (key: string, fallback = ''): string => {
  const value = config()[key];
  return typeof value === 'string' ? value.trim() : fallback;
};

export const env = {
  youtubeApiKey: read('YOUTUBE_API_KEY'),
  youtubeApiBase: read('YOUTUBE_API_BASE', 'https://www.googleapis.com/youtube/v3'),
  jamendoClientId: read('JAMENDO_CLIENT_ID'),
  fmaApiKey: read('FMA_API_KEY'),
  openverseBaseUrl: read('OPENVERSE_BASE_URL', 'https://api.openverse.org/v1'),
  internetArchiveBaseUrl: read('INTERNET_ARCHIVE_BASE_URL', 'https://archive.org'),
  ccmixterBaseUrl: read('CCMIXTER_BASE_URL', 'https://ccmixter.org'),
  /** Optional server-side proxy: {AJ_PROXY_URL}/youtube/search?part=... */
  proxyUrl: read('AJ_PROXY_URL'),
  /** Wi-Fi-only downloads preference default. */
  wifiOnlyDefault: read('AJ_WIFI_ONLY', 'false') === 'true',
  maxConcurrentDownloads: Number(read('AJ_MAX_CONCURRENT_DOWNLOADS', '3')) || 3,
} as const;

export const youtubeConfigured = (): boolean => env.youtubeApiKey.length > 0;
export const jamendoConfigured = (): boolean => env.jamendoClientId.length > 0;
export const fmaConfigured = (): boolean => env.fmaApiKey.length > 0;

export function youtubeRequestUrl(path: string, params: Record<string, string>): string {
  const search = new URLSearchParams(params).toString();
  if (env.proxyUrl) {
    return `${env.proxyUrl.replace(/\/$/, '')}/youtube/${path}?${search}`;
  }
  return `${env.youtubeApiBase.replace(/\/$/, '')}/${path}?${search}`;
}

export function redactKey(key: string): string {
  if (!key) return 'not set';
  if (key.length <= 8) return '••••';
  return `${key.slice(0, 4)}••••${key.slice(-4)}`;
}
