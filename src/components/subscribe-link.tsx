"use client";

import { useSyncExternalStore, type ReactNode } from "react";
import { appLink, detectPlatform, isInAppBrowser } from "@/lib/in-app-browser";

/**
 * Renders the plain https link on the server. After hydration, inside an
 * in-app browser, upgrades it to an app link (intent:// on Android,
 * vnd.youtube:// on iOS) with https as the fallback.
 */
const noopSubscribe = () => () => undefined;
const cache = new Map<string, string>();
function upgradedFor(href: string): string {
  let v = cache.get(href);
  if (v === undefined) {
    v = isInAppBrowser() ? appLink(href, detectPlatform()) : href;
    cache.set(href, v);
  }
  return v;
}

export function SubscribeLink({ href, children, className, rel = "me noopener" }: { href: string; children: ReactNode; className?: string; rel?: string }) {
  // Server snapshot: the https link. Client snapshot: upgraded once, cached per href.
  const url = useSyncExternalStore(
    noopSubscribe,
    () => upgradedFor(href),
    () => href,
  );
  return (
    <a href={url} className={className} rel={rel} data-upgraded={url !== href ? "true" : undefined}>
      {children}
    </a>
  );
}
