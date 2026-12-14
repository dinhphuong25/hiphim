import openNextWorker, {
  DOQueueHandler,
  DOShardedTagCache,
  BucketCachePurge,
} from "./.open-next/worker.js";

export { DOQueueHandler, DOShardedTagCache, BucketCachePurge };

const ALLOWED_IMAGE_HOSTS = new Set([
  "phimimg.com",
  "img.phimapi.com",
  "img.ophim.live",
  "img.ophim1.com",
  "img.ophim.cc",
  "img.ophim5.com",
  "phim.nguonc.com",
]);

const ALLOWED_WIDTHS = [180, 280, 360, 768, 1280];
const ALLOWED_HEIGHTS = new Set([108]);
const TRACKING_PARAMS = [
  "fbclid",
  "gclid",
  "wbraid",
  "gbraid",
  "ref",
  "source",
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "utm_term",
  "utm_content",
];

const CANONICAL_HOSTS = new Set(["hiphim.one", "rapphimchill.app"]);
const HTML_FRESH_TTL_SEC = 300;
const HTML_STALE_TTL_SEC = 3600;
const KV_HOME_WRITE_INTERVAL_MS = 300_000;

let lastKvHomeWriteTs = 0;

function quantizeWidth(raw) {
  const num = Number(raw);
  if (!Number.isFinite(num) || num <= 0) return 360;
  for (const bucket of ALLOWED_WIDTHS) {
    if (num <= bucket) return bucket;
  }
  return 1280;
}

function selectOutputFormat(acceptHeader) {
  const accept = (acceptHeader || "").toLowerCase();
  if (accept.includes("image/avif")) return "avif";
  if (accept.includes("image/webp")) return "webp";
  return "jpeg";
}

function isCacheablePublicHtmlRoute(url) {
  if (!CANONICAL_HOSTS.has(url.hostname.toLowerCase())) return false;
  const p = url.pathname;
  return (
    p === "/" ||
    p === "/new-updates" ||
    p === "/bang-xep-hang" ||
    p.startsWith("/phim/")
  );
}

function hasBypassOrAuthState(request, url) {
  if (
    url.searchParams.has("bypass") ||
    url.searchParams.has("refresh") ||
    url.searchParams.has("nocache")
  ) {
    return true;
  }

  // Never cache RSC flight data, server actions, or Next router prefetches in HTML cache
  const h = request.headers;
  if (
    h.get("rsc") ||
    h.get("next-action") ||
    h.get("next-router-prefetch") ||
    h.get("next-router-segment-prefetch") ||
    h.get("next-router-state-tree")
  ) {
    return true;
  }

  const accept = (h.get("accept") || "").toLowerCase();
  if (!accept.includes("text/html") && !accept.includes("*/*")) {
    return true;
  }

  const cookie = h.get("cookie") || "";
  if (
    cookie.includes("hiphim_user_session") ||
    cookie.includes("hiphim_admin_session") ||
    cookie.includes("hiphim_maintenance_active") ||
    cookie.includes("hiphim_maintenance_bypass")
  ) {
    return true;
  }

  return false;
}

function buildCanonicalHtmlCacheKey(url, versionId) {
  const clean = new URL(url.toString());
  for (const param of TRACKING_PARAMS) {
    clean.searchParams.delete(param);
  }
  clean.searchParams.sort();
  clean.searchParams.set("__v", versionId);
  return new Request(clean.toString(), { method: "GET" });
}

function buildCacheableHtmlResponse(originRes, cacheStatus, freshTtlSec) {
  const headers = new Headers(originRes.headers);
  headers.delete("set-cookie");
  headers.set(
    "Cache-Control",
    `public, max-age=60, s-maxage=${freshTtlSec}, stale-while-revalidate=${HTML_STALE_TTL_SEC}`
  );
  headers.set(
    "CDN-Cache-Control",
    `public, max-age=${freshTtlSec}, stale-while-revalidate=${HTML_STALE_TTL_SEC}`
  );
  headers.set(
    "Cloudflare-CDN-Cache-Control",
    `public, max-age=${freshTtlSec}, stale-while-revalidate=${HTML_STALE_TTL_SEC}`
  );
  headers.set("X-HiPhim-Edge-Cache", cacheStatus);
  headers.set("X-HiPhim-Cached-At", String(Date.now()));
  return new Response(originRes.body, {
    status: originRes.status,
    statusText: originRes.statusText,
    headers,
  });
}

async function handleFirstPartyImageOptimize(request, ctx) {
  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response("Method Not Allowed", { status: 405 });
  }

  const url = new URL(request.url);
  const rawSource = url.searchParams.get("u");
  if (!rawSource) {
    return new Response("Missing image URL", { status: 400 });
  }

  let parsedSource;
  try {
    parsedSource = new URL(rawSource);
  } catch {
    return new Response("Invalid image URL", { status: 400 });
  }

  if (
    parsedSource.protocol !== "https:" ||
    !ALLOWED_IMAGE_HOSTS.has(parsedSource.hostname.toLowerCase())
  ) {
    return new Response("Forbidden image origin", { status: 403 });
  }

  const width = quantizeWidth(url.searchParams.get("w"));
  const rawHeight = Number(url.searchParams.get("h"));
  const height = ALLOWED_HEIGHTS.has(rawHeight) ? rawHeight : undefined;
  const quality = Number(url.searchParams.get("q")) <= 72 ? 70 : 78;
  const fit = url.searchParams.get("fit") === "cover" ? "cover" : "scale-down";
  const format = selectOutputFormat(request.headers.get("accept"));

  const cache = typeof caches !== "undefined" ? caches.default : null;
  const cacheKeyUrl = new URL("https://hiphim.one/_img");
  cacheKeyUrl.searchParams.set("u", parsedSource.toString());
  cacheKeyUrl.searchParams.set("w", String(width));
  if (height) cacheKeyUrl.searchParams.set("h", String(height));
  cacheKeyUrl.searchParams.set("q", String(quality));
  cacheKeyUrl.searchParams.set("fit", fit);
  cacheKeyUrl.searchParams.set("f", format);
  const cacheKey = new Request(cacheKeyUrl.toString(), { method: "GET" });

  if (cache) {
    const cached = await cache.match(cacheKey);
    if (cached) {
      const hitHeaders = new Headers(cached.headers);
      hitHeaders.set("X-HiPhim-Img-Cache", "HIT");
      return new Response(request.method === "HEAD" ? null : cached.body, {
        status: cached.status,
        headers: hitHeaders,
      });
    }
  }

  const imageOpts = {
    width,
    ...(height ? { height } : {}),
    fit,
    quality,
    format,
  };

  let upstreamRes = null;
  let mode = "cf-transform";

  try {
    const res = await fetch(parsedSource.toString(), {
      cf: {
        image: imageOpts,
        cacheEverything: true,
        cacheTtl: 2592000,
      },
      headers: {
        "User-Agent": "Mozilla/5.0 (compatible; HiPhimImageOptimizer/1.0)",
        Accept: "image/avif,image/webp,image/*,*/*;q=0.8",
      },
    });
    const ct = (res.headers.get("content-type") || "").toLowerCase();
    if (res.ok && ct.startsWith("image/")) {
      upstreamRes = res;
    }
  } catch {
    upstreamRes = null;
  }

  // Graceful fallback to direct upstream image if CF Transform quota (9422) or upstream format fails
  if (!upstreamRes) {
    mode = "origin-fallback";
    try {
      const fallbackRes = await fetch(parsedSource.toString(), {
        cf: { cacheEverything: true, cacheTtl: 604800 },
        headers: {
          "User-Agent": "Mozilla/5.0 (compatible; HiPhimImageOptimizer/1.0)",
          Accept: "image/*",
        },
      });
      if (!fallbackRes.ok) {
        return new Response("Upstream image unavailable", { status: fallbackRes.status });
      }
      upstreamRes = fallbackRes;
    } catch {
      return new Response("Image fetch failed", { status: 502 });
    }
  }

  const maxAge = mode === "cf-transform" ? 2592000 : 604800;
  const outHeaders = new Headers();
  outHeaders.set("Content-Type", upstreamRes.headers.get("content-type") || "image/webp");
  outHeaders.set("Cache-Control", `public, max-age=${maxAge}, s-maxage=${maxAge}, immutable`);
  outHeaders.set("CDN-Cache-Control", `public, max-age=${maxAge}`);
  outHeaders.set("Vary", "Accept");
  outHeaders.set("X-Content-Type-Options", "nosniff");
  outHeaders.set("X-HiPhim-Img", mode);
  outHeaders.set("X-HiPhim-Img-Cache", "MISS");

  const finalRes = new Response(upstreamRes.body, {
    status: 200,
    headers: outHeaders,
  });

  if (cache) {
    ctx.waitUntil(cache.put(cacheKey, finalRes.clone()).catch(() => {}));
  }

  if (request.method === "HEAD") {
    return new Response(null, { status: 200, headers: outHeaders });
  }
  return finalRes;
}

async function fetchAndCacheHtml(request, env, ctx, cacheKey, isCleanHome, kvHomeKey, freshTtlSec) {
  const originRes = await openNextWorker.fetch(request, env, ctx);
  const contentType = (originRes.headers.get("content-type") || "").toLowerCase();
  const hasSetCookie = originRes.headers.has("set-cookie");

  if (originRes.status !== 200 || hasSetCookie || !contentType.includes("text/html")) {
    return originRes;
  }

  // Buffer clean HTML so we can store both in caches.default and (for `/`) in global HIPHIM_KV
  const htmlText = await originRes.text();
  const baseHeaders = new Headers(originRes.headers);
  baseHeaders.delete("set-cookie");
  baseHeaders.delete("content-length");
  baseHeaders.set(
    "Cache-Control",
    `public, max-age=60, s-maxage=${freshTtlSec}, stale-while-revalidate=${HTML_STALE_TTL_SEC}`
  );
  baseHeaders.set(
    "CDN-Cache-Control",
    `public, max-age=${freshTtlSec}, stale-while-revalidate=${HTML_STALE_TTL_SEC}`
  );
  baseHeaders.set(
    "Cloudflare-CDN-Cache-Control",
    `public, max-age=${freshTtlSec}, stale-while-revalidate=${HTML_STALE_TTL_SEC}`
  );
  baseHeaders.set("X-HiPhim-Cached-At", String(Date.now()));

  const cacheableRes = new Response(htmlText, {
    status: 200,
    headers: baseHeaders,
  });

  // Store in PoP edge cache with max-age equal to stale window so SWR hits stay in caches.default
  const edgeStoreHeaders = new Headers(baseHeaders);
  edgeStoreHeaders.set(
    "Cache-Control",
    `public, max-age=${HTML_STALE_TTL_SEC}, s-maxage=${HTML_STALE_TTL_SEC}`
  );
  const edgeStoreRes = new Response(htmlText, {
    status: 200,
    headers: edgeStoreHeaders,
  });

  const edgeCache = typeof caches !== "undefined" ? caches.default : null;
  if (edgeCache) {
    ctx.waitUntil(edgeCache.put(cacheKey, edgeStoreRes).catch(() => {}));
  }

  // Persist clean anonymous homepage HTML into global KV (throttled to <= 1 write per 5 min)
  if (isCleanHome && env?.HIPHIM_KV && htmlText.length > 5000) {
    const now = Date.now();
    if (now - lastKvHomeWriteTs >= KV_HOME_WRITE_INTERVAL_MS) {
      lastKvHomeWriteTs = now;
      const kvPayload = JSON.stringify({
        html: htmlText,
        cachedAt: now,
        csp: baseHeaders.get("content-security-policy") || "",
      });
      ctx.waitUntil(
        env.HIPHIM_KV.put(kvHomeKey, kvPayload, { expirationTtl: HTML_STALE_TTL_SEC }).catch(() => {})
      );
    }
  }

  const returnHeaders = new Headers(baseHeaders);
  returnHeaders.set("X-HiPhim-Edge-Cache", "MISS");
  return new Response(htmlText, { status: 200, headers: returnHeaders });
}

export default {
  async fetch(request, env, ctx) {
    if (typeof env?.RESEND_API_KEY === "string") {
      const runtimeEnv = globalThis.__ENV__ || (globalThis.__ENV__ = {});
      runtimeEnv.RESEND_API_KEY = env.RESEND_API_KEY;
    }

    const url = new URL(request.url);

    // 1. First-party Edge Image Transformer (zero third-party trackers)
    if (url.pathname === "/_img") {
      return handleFirstPartyImageOptimize(request, ctx);
    }

    // 2. Full-page Edge HTML Cache (caches.default SWR + global HIPHIM_KV cold-PoP fallback)
    if (
      request.method === "GET" &&
      isCacheablePublicHtmlRoute(url) &&
      !hasBypassOrAuthState(request, url)
    ) {
      const versionId = env?.CF_VERSION_METADATA?.id || "v1";
      const freshTtlSec = url.pathname.startsWith("/phim/") ? 600 : HTML_FRESH_TTL_SEC;
      const cacheKey = buildCanonicalHtmlCacheKey(url, versionId);
      const isCleanHome = url.pathname === "/" && !url.search;
      const kvHomeKey = `edge-html:home:${versionId}`;

      // Tier A: Local Cloudflare PoP caches.default (~2-10ms)
      const edgeCache = typeof caches !== "undefined" ? caches.default : null;
      if (edgeCache) {
        try {
          const edgeHit = await edgeCache.match(cacheKey);
          if (edgeHit) {
            const cachedAt = Number(edgeHit.headers.get("X-HiPhim-Cached-At") || 0);
            const ageSec = cachedAt > 0 ? Math.floor((Date.now() - cachedAt) / 1000) : 0;
            const isStale = ageSec >= freshTtlSec;

            if (isStale) {
              ctx.waitUntil(
                fetchAndCacheHtml(
                  request.clone(),
                  env,
                  ctx,
                  cacheKey,
                  isCleanHome,
                  kvHomeKey,
                  freshTtlSec
                ).catch(() => {})
              );
            }

            return buildCacheableHtmlResponse(
              edgeHit,
              isStale ? "STALE" : "HIT",
              freshTtlSec
            );
          }
        } catch {
          // Fall through to KV / origin
        }
      }

      // Tier B: Global Cloudflare KV cold-PoP fallback for `/` (~15-40ms even in Iowa/EU!)
      if (isCleanHome && env?.HIPHIM_KV) {
        try {
          const kvData = await env.HIPHIM_KV.get(kvHomeKey, "json");
          if (kvData && typeof kvData.html === "string" && kvData.html.length > 5000) {
            const ageSec = kvData.cachedAt
              ? Math.floor((Date.now() - kvData.cachedAt) / 1000)
              : 0;
            const isStale = ageSec >= freshTtlSec;

            const headers = new Headers({
              "Content-Type": "text/html; charset=utf-8",
              "Cache-Control": `public, max-age=60, s-maxage=${freshTtlSec}, stale-while-revalidate=${HTML_STALE_TTL_SEC}`,
              "CDN-Cache-Control": `public, max-age=${freshTtlSec}, stale-while-revalidate=${HTML_STALE_TTL_SEC}`,
              "Cloudflare-CDN-Cache-Control": `public, max-age=${freshTtlSec}, stale-while-revalidate=${HTML_STALE_TTL_SEC}`,
              "Strict-Transport-Security": "max-age=63072000; includeSubDomains; preload",
              "X-Frame-Options": "SAMEORIGIN",
              "X-Content-Type-Options": "nosniff",
              "Referrer-Policy": "strict-origin-when-cross-origin",
              "Cross-Origin-Opener-Policy": "same-origin-allow-popups",
              "Permissions-Policy":
                "camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()",
              Vary: "Accept-Encoding",
              "X-HiPhim-Edge-Cache": isStale ? "KV-STALE" : "KV-HIT",
              "X-HiPhim-Cached-At": String(kvData.cachedAt || Date.now()),
            });
            if (kvData.csp) {
              headers.set("Content-Security-Policy", kvData.csp);
            }

            // Warm this PoP's caches.default in background
            if (edgeCache) {
              const edgeStoreHeaders = new Headers(headers);
              edgeStoreHeaders.set(
                "Cache-Control",
                `public, max-age=${HTML_STALE_TTL_SEC}, s-maxage=${HTML_STALE_TTL_SEC}`
              );
              ctx.waitUntil(
                edgeCache
                  .put(cacheKey, new Response(kvData.html, { status: 200, headers: edgeStoreHeaders }))
                  .catch(() => {})
              );
            }

            if (isStale) {
              ctx.waitUntil(
                fetchAndCacheHtml(
                  request.clone(),
                  env,
                  ctx,
                  cacheKey,
                  isCleanHome,
                  kvHomeKey,
                  freshTtlSec
                ).catch(() => {})
              );
            }

            return new Response(kvData.html, { status: 200, headers });
          }
        } catch {
          // Fall through to origin SSR
        }
      }

      // Tier C: Origin SSR render -> cache in PoP + global KV
      return fetchAndCacheHtml(request, env, ctx, cacheKey, isCleanHome, kvHomeKey, freshTtlSec);
    }

    // 3. All other requests (API, Auth, Admin, RSC, POST, Watch) -> OpenNext directly
    return openNextWorker.fetch(request, env, ctx);
  },
};
