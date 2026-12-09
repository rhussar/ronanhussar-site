/**
 * Followers mostly arrive from social links on phones, often inside an
 * in-app browser (Instagram, X, LinkedIn, YouTube). Those browsers cannot
 * open the YouTube app from a plain https link, so after hydration the
 * Subscribe link is upgraded to an app link, with https as the fallback.
 * The server always renders the https link.
 */

export type Platform = "ios" | "android" | "other";

export function detectPlatform(ua = navigator.userAgent): Platform {
  if (/iPhone|iPad|iPod/i.test(ua)) return "ios";
  if (/Android/i.test(ua)) return "android";
  return "other";
}

const IN_APP_RE =
  /Instagram|FBAN|FBAV|FB_IAB|Twitter|TwitterAndroid|LinkedInApp|Line\/|Snapchat|TikTok|BytedanceWebview|YouTube|GSA\//i;

export function isInAppBrowser(ua = navigator.userAgent): boolean {
  if (IN_APP_RE.test(ua)) return true;
  // Android WebView marks itself with "; wv)".
  if (/Android/i.test(ua) && /; wv\)/.test(ua)) return true;
  return false;
}

/** Extract a YouTube channel handle or id from a public URL. */
function youtubeTarget(url: URL): { handle?: string; channelId?: string } {
  const m = /^\/(@[^/]+)/.exec(url.pathname);
  if (m) return { handle: m[1] };
  const c = /^\/channel\/([^/]+)/.exec(url.pathname);
  if (c) return { channelId: c[1] };
  return {};
}

/**
 * The best link for this platform. Android uses an intent:// URL with the
 * https fallback embedded; iOS uses the vnd.youtube scheme for YouTube and
 * https for the rest (universal links already hand off to the apps).
 */
export function appLink(httpsUrl: string, platform: Platform): string {
  let url: URL;
  try {
    url = new URL(httpsUrl);
  } catch {
    return httpsUrl;
  }
  const isYouTube = /(^|\.)youtube\.com$/.test(url.hostname);

  if (platform === "android") {
    const scheme = url.protocol.replace(":", "");
    const pkg = isYouTube
      ? "com.google.android.youtube"
      : /instagram\.com$/.test(url.hostname)
        ? "com.instagram.android"
        : /(^|\.)x\.com$|twitter\.com$/.test(url.hostname)
          ? "com.twitter.android"
          : /linkedin\.com$/.test(url.hostname)
            ? "com.linkedin.android"
            : null;
    if (!pkg) return httpsUrl;
    return `intent://${url.host}${url.pathname}${url.search}#Intent;scheme=${scheme};package=${pkg};S.browser_fallback_url=${encodeURIComponent(httpsUrl)};end`;
  }

  if (platform === "ios" && isYouTube) {
    const t = youtubeTarget(url);
    if (t.channelId) return `vnd.youtube://www.youtube.com/channel/${t.channelId}`;
    if (t.handle) return `vnd.youtube://www.youtube.com/${t.handle}`;
  }
  return httpsUrl;
}
