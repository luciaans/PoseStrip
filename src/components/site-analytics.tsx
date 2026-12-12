"use client";

import { usePathname } from "next/navigation";
import Script from "next/script";
import { useEffect, useRef, useSyncExternalStore } from "react";
import { siteOrigin } from "@/lib/seo";

const measurementId = "G-FY7738KS9S";
const campaignKeys = ["utm_source", "utm_medium", "utm_campaign", "utm_id", "utm_content", "utm_term"];
const subscribe = () => () => {};
const isProduction = () => window.location.origin === siteOrigin;
const serverIsProduction = () => false;

function pageLocation() {
  const current = new URL(window.location.href);
  const page = new URL(current.pathname, current.origin);
  for (const key of campaignKeys) {
    const value = current.searchParams.get(key);
    if (value) page.searchParams.set(key, value);
  }
  return page.href;
}

export function SiteAnalytics() {
  const pathname = usePathname();
  const enabled = useSyncExternalStore(subscribe, isProduction, serverIsProduction);
  const previousPage = useRef("");

  useEffect(() => {
    if (!enabled || !pathname) return;
    const page = pageLocation();
    if (previousPage.current === page) return;
    const analytics = window as Window & { dataLayer?: IArguments[] };
    const queue = analytics.dataLayer ??= [];
    // The Google tag reads commands queued as arguments objects.
    // eslint-disable-next-line prefer-rest-params
    const gtag: (...args: unknown[]) => void = function () { queue.push(arguments); };
    const referrer = document.referrer ? new URL(document.referrer) : null;
    const previous = previousPage.current || (referrer ? `${referrer.origin}${referrer.pathname}` : "");

    if (!previousPage.current) {
      gtag("js", new Date());
      gtag("config", measurementId, { send_page_view: false, allow_google_signals: false, allow_ad_personalization_signals: false });
    }
    gtag("event", "page_view", { page_location: page, page_referrer: previous });
    previousPage.current = page;
  }, [enabled, pathname]);

  return enabled ? <Script src={`https://www.googletagmanager.com/gtag/js?id=${measurementId}`} strategy="afterInteractive" /> : null;
}
