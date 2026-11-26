import { supabase } from "./supabase";

const CTX = "tino_ctx";
const LAST = "tino_last";

const hostOf = (raw) => {
  if (!raw) return "";
  try {
    return new URL(raw).hostname.replace(/^www\./, "").toLowerCase();
  } catch {
    return "";
  }
};

const classify = (host, utm) => {
  const fromUtm = (utm || "").trim().toLowerCase();
  if (fromUtm) return fromUtm.slice(0, 80);
  if (!host) return "direct";
  if (host.includes("google.")) return "google";
  if (host.includes("instagram.")) return "instagram";
  if (host.includes("linkedin.")) return "linkedin";
  if (host.includes("facebook.") || host === "fb.com" || host.endsWith(".fb.com"))
    return "facebook";
  if (host === "t.co" || host.includes("twitter.") || host === "x.com") return "x";
  if (host.includes("bing.")) return "bing";
  if (host.includes("github.")) return "github";
  if (host.includes("tiktok.")) return "tiktok";
  if (host.includes("whatsapp.")) return "whatsapp";
  return host.slice(0, 80);
};

const readCtx = () => {
  try {
    const saved = sessionStorage.getItem(CTX);
    if (saved) return JSON.parse(saved);
  } catch {
    /* ignore */
  }

  const params = new URLSearchParams(window.location.search);
  const own = window.location.hostname.replace(/^www\./, "").toLowerCase();
  const refHost = hostOf(document.referrer);
  const external = refHost && refHost !== own ? refHost : "";
  const ctx = {
    sid:
      (crypto.randomUUID && crypto.randomUUID()) ||
      `${Date.now()}-${Math.random().toString(16).slice(2)}`,
    source: classify(external, params.get("utm_source")),
    referrer_host: external || null,
    utm_source: params.get("utm_source") || null,
    utm_medium: params.get("utm_medium") || null,
    utm_campaign: params.get("utm_campaign") || null,
  };

  try {
    sessionStorage.setItem(CTX, JSON.stringify(ctx));
  } catch {
    /* ignore */
  }
  return ctx;
};

export const trackPage = (pathname) => {
  if (!supabase) return;
  if (!pathname || pathname.startsWith("/tino")) return;
  if (window.navigator.webdriver) return;

  const stamp = `${pathname}|${Date.now()}`;
  try {
    const prev = sessionStorage.getItem(LAST);
    if (prev) {
      const [prevPath, prevAt] = prev.split("|");
      if (prevPath === pathname && Date.now() - Number(prevAt) < 12000) return;
    }
    sessionStorage.setItem(LAST, stamp);
  } catch {
    /* ignore */
  }

  const ctx = readCtx();
  const device = window.innerWidth < 768 ? "movil" : "escritorio";

  supabase
    .from("visits")
    .insert({
      path: pathname.slice(0, 300),
      referrer_host: ctx.referrer_host,
      source: ctx.source,
      utm_source: ctx.utm_source,
      utm_medium: ctx.utm_medium,
      utm_campaign: ctx.utm_campaign,
      lang: (navigator.language || "").slice(0, 16),
      device,
      session_id: ctx.sid,
    })
    .then(({ error }) => {
      if (error && process.env.NODE_ENV === "development") {
        console.warn("tino track", error.message);
      }
    });
};
