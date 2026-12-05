const frontendHost = process.env.NUXT_HOST || "127.0.0.1";
const frontendPort = Number(process.env.NUXT_PORT || "3000");
// Dev server only: ngrok tunnels (a free tunnel gets a new subdomain each run;
// a leading dot lets Vite accept every subdomain) plus NUXT_VITE_ALLOWED_HOSTS.
const viteAllowedHosts = [
  ".ngrok-free.app",
  ".ngrok-free.dev",
  ...(process.env.NUXT_VITE_ALLOWED_HOSTS || "")
    .split(",")
    .map((host) => host.trim())
    .filter((host) => host.length > 0),
];
const defaultImageDomains = [
  "pub-156bce602951490e82e2418f1402419f.r2.dev",
];
const imageDomains = [
  ...new Set([
    ...defaultImageDomains,
    ...(process.env.NUXT_IMAGE_DOMAINS || "")
      .split(",")
      .map((host) => host.trim())
      .filter((host) => host.length > 0),
  ]),
];
const longTermImageCacheHeaders = {
  "cache-control": "public, max-age=31536000, immutable",
};
// /public files are cached for a year like hashed assets (a day was flagged by
// Lighthouse and made repeat visits re-download ~1 MB). Their names are not
// hashed, so a changed image must be saved under a NEW file name.
const publicAssetCacheHeaders = {
  "cache-control": "public, max-age=31536000",
};
// Content Security Policy, enforced since 2026-10-25 after a run in
// report-only mode: the pages, with GA4 and Yandex Metrika on, reported
// nothing beyond what is listed here. It lists the hosts the site uses: the
// CMS and its R2 media, Spline scenes (scene files and the runtime's wasm),
// Cloudflare's analytics beacon, GA4 and Yandex Metrika (its tag frame too).
// Added for the tags of plugins/analytics.client.ts and the request form:
// Meta Pixel (its script from connect.facebook.net, its hits to
// www.facebook.com), Google Ads conversions (www.googleadservices.com,
// googleads.g.doubleclick.net, www.google.com and td.doubleclick.net's frame)
// and Cloudflare Turnstile (challenges.cloudflare.com, a script and a frame).
// GTM loads from www.googletagmanager.com, already listed; the tags set up in
// it may need hosts of their own. The visitor tracker posts to the site
// itself (/api/ob, 'self').
const contentSecurityPolicy = (scriptExtra = "") => [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'${scriptExtra} https://static.cloudflareinsights.com https://www.googletagmanager.com https://mc.yandex.ru https://prod.spline.design https://connect.facebook.net https://www.googleadservices.com https://googleads.g.doubleclick.net https://challenges.cloudflare.com`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data:",
  "connect-src 'self' https://onebrandingbackend.up.railway.app https://*.r2.dev https://prod.spline.design https://cdn.spline.design https://cloudflareinsights.com https://*.google-analytics.com https://www.googletagmanager.com https://mc.yandex.ru https://mc.yandex.com https://www.facebook.com https://www.google.com https://www.googleadservices.com https://*.doubleclick.net",
  "media-src 'self' data: blob: https://*.r2.dev",
  "worker-src 'self' blob:",
  // Google Maps embed on the contact page (the office map).
  "frame-src 'self' https://mc.yandex.ru https://mc.yandex.com https://www.google.com https://td.doubleclick.net https://challenges.cloudflare.com",
  "frame-ancestors 'self'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
].join("; ");
// The Spline robot's runtime calls eval: only the pages that show it (the
// home page, and /projects in its grid view) may.
const homeContentSecurityPolicy = contentSecurityPolicy(" 'unsafe-eval'");
const splinePages = ["/", "/projects"];
const securityHeaders = {
  // Every subdomain (www included) is served over HTTPS by Cloudflare.
  "strict-transport-security": "max-age=31536000; includeSubDomains",
  "content-security-policy": contentSecurityPolicy(),
  "x-frame-options": "SAMEORIGIN",
  "x-content-type-options": "nosniff",
  "referrer-policy": "strict-origin-when-cross-origin",
  "cross-origin-opener-policy": "same-origin",
  // The site needs none of the device features; nothing on it (or embedded in it) may ask.
  "permissions-policy": "camera=(), microphone=(), geolocation=(), payment=(), usb=(), browsing-topics=()",
};
const cachedPages = ["/", "/about", "/about/ceo", "/contact", "/pricing", "/one-guarantee", "/projects", "/news", "/services", "/privacy"];
// Every language but the default one lives under its own prefix.
const localePrefixes = ["", "/ru", "/uz"];
// Rendered pages are kept in the server's memory for 5 minutes and refreshed in
// the background after that (stale-while-revalidate), so most visitors get the
// HTML without a render or a CMS round trip. (`isr` only works on Vercel and
// Netlify; on this Node server it did nothing.) The cached render sees only the
// headers listed in `varies`: the host ones keep each domain's canonical URLs.
const pageCache = {
  cache: { swr: true, maxAge: 300, varies: ["host", "x-forwarded-host", "x-forwarded-proto"] },
};
// A reloaded (or full-page back/forward) page stays where the visitor was, and
// shows the sections there as they were. Without this the browser first paints
// the top of the page (the hero), and the scroll-driven sections show their
// server state (the first manifesto statement, the hero fully lit) until their
// script runs: the section looked as if it had started over.
// This inline script runs first thing in <head>: for a reload with a saved
// position (written by plugins/lenis.client.ts: sessionStorage on every scroll,
// taken first on a reload; history.state.scroll, taken first on a
// back/forward, as the plugin does) it hides
// the body (class ob-restoring, kept in layout, so it can still be scrolled)
// and scrolls as soon as the server HTML is parsed (DOMContentLoaded, a few
// frames of retry while it is still growing). The plugin shows the page once
// the app has hydrated and the sections have drawn themselves for that
// position. A 3 s timer here (rAF does not run in a background tab, and the
// app may fail) makes sure the page is never left hidden. Any other visit (a
// new navigation, no saved position) is left alone.
const restoreScrollScript = [
  "(function(){try{",
  'var n=performance.getEntriesByType("navigation")[0];',
  'if(!n||n.type!=="reload"&&n.type!=="back_forward")return;',
  "var s=history.state&&history.state.scroll,h=s&&s.top,v=null;",
  'try{v=sessionStorage.getItem("ob-scroll:"+location.pathname+location.search)}catch(e){}',
  "var st=v!==null&&isFinite(v)?+v:undefined;",
  'var top=n.type==="reload"?(st!==undefined?st:h):(h!=null?h:st);',
  "if(!(top>0))return;",
  "var r=document.documentElement,t0=Date.now();",
  'r.classList.add("ob-restoring");',
  "var go=function(){",
  'try{window.scrollTo({top:top,left:0,behavior:"instant"})}catch(e){window.scrollTo(0,top)}',
  "if(Math.abs(window.scrollY-top)>2&&Date.now()-t0<1500)requestAnimationFrame(go)};",
  'if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",go);else go();',
  'setTimeout(function(){r.classList.remove("ob-restoring")},3000)',
  "}catch(e){}})();",
].join("");
const restoreScrollStyle = "html.ob-restoring body{visibility:hidden}";
// The loader (components/PageLoader.vue) is for the first entry to the site in
// a tab: when it starts it writes "ob-intro" to sessionStorage. Every later
// full page load in that tab (a refresh, another page opened by its address,
// back/forward) is marked by this script, which runs first thing in <head>,
// before anything is painted: <html> gets data-intro-seen, which hides the
// loader's markup (it is in the server HTML of every page, and the pages are
// cached, so the server cannot know who has seen it), and `ob-loading`, which
// the server put on <html>, comes off, so the hero's and the projects film's
// entrances do not wait for a loader that will not play. Without sessionStorage
// (blocked) the loader plays on every load, as it did.
const introSeenScript = [
  "(function(){try{",
  'if(sessionStorage.getItem("ob-intro")!=="seen")return;',
  "var r=document.documentElement;",
  'r.setAttribute("data-intro-seen","");',
  'r.classList.remove("ob-loading")',
  "}catch(e){}})();",
].join("");
const introSeenStyle = "html[data-intro-seen] .ob-loader{display:none!important}";

export default defineNuxtConfig({
  // Keep the generated project references identical in dev, prepare and build.
  buildDir: ".nuxt",
  // @nuxt/fonts was removed: it inlined ~30 unused Poppins/Inter/Oswald @font-face
  // rules into every page, while `body * { font-family: inherit !important }`
  // (tailwind.css) means only the self-hosted SF Pro WOFF2 files are rendered.
  modules: [
    // Generates the ESLint flat config (eslint.config.mjs extends it); dev only.
    "@nuxt/eslint",
    "@nuxt/image",
    "@nuxtjs/i18n",
    "@nuxtjs/tailwindcss",
    "nuxt-marquee",
    // nuxt-swiper was removed: nothing uses Swiper, yet its client plugin loaded
    // and registered swiper/element (~185 KB of JS) on every page.
    "nuxt-keen-slider",
  ],

  css: ["~/assets/css/tailwind.css", "~/assets/css/guarantee-pill.css", "~/assets/css/green-text.css"],

  app: {
    head: {
      htmlAttrs: { lang: "en" },
      title: "OneBranding",
      meta: [
        { charset: "utf-8" },
        { name: "viewport", content: "width=device-width, initial-scale=1, viewport-fit=cover" },
        // No site-wide description here: every route sets its own in its
        // language (usePageSeo). A Russian one here replaced the page's in the
        // browser after hydration, and Google, which renders pages, showed it
        // under the English home page's title.
        { name: "theme-color", content: "#000000" },
        { name: "format-detection", content: "telephone=no" },
        { name: "apple-mobile-web-app-title", content: "OneBranding" },
        // The same policy the server sends as a header (securityHeaders above).
        { name: "referrer", content: "strict-origin-when-cross-origin" },
        { property: "og:site_name", content: "OneBranding" },
        { property: "og:type", content: "website" },
      ],
      link: [
        { rel: "icon", href: "/favicon.ico", sizes: "48x48" },
        { rel: "icon", type: "image/svg+xml", href: "/General/favicon.svg" },
        // The ICO (48px, for Google and old browsers) and the SVG cover every
        // size; the 96px PNG and the touch icon's sizes added nothing.
        { rel: "apple-touch-icon", href: "/General/apple-touch-icon.png" },
        { rel: "manifest", href: "/site.webmanifest" },
        { rel: "sitemap", type: "application/xml", href: "/sitemap.xml" },
        // Faces drawn above the fold (~40 KB each): body copy, and the bold
        // display face of the home slogan, the page's largest paint (LCP).
        { rel: "preload", as: "font", type: "font/woff2", href: "/fonts/v2/SF-Pro-Text-Regular.woff2", crossorigin: "" },
        { rel: "preload", as: "font", type: "font/woff2", href: "/fonts/v2/SF-Pro-Display-Bold.woff2", crossorigin: "" },
      ],
      // See restoreScrollScript and introSeenScript above (inline: allowed by
      // the CSP's 'unsafe-inline').
      style: [{ innerHTML: restoreScrollStyle + introSeenStyle, tagPriority: "critical" }],
      script: [
        { innerHTML: restoreScrollScript, tagPriority: "critical" },
        { innerHTML: introSeenScript, tagPriority: "critical" },
      ],
    },
  },

  runtimeConfig: {
    // Server-only: the backend's GraphQL URL on Railway's private network
    // (NUXT_GRAPHQL_URL_INTERNAL). See server/plugins/internal-graphql.ts.
    graphqlUrlInternal: "",
    // Server-only: the CRM/analytics dashboard on Railway's private network
    // (NUXT_DASHBOARD_INTERNAL_URL, e.g. http://dashboard.railway.internal:3000)
    // and the secret the /api/ob proxy sends it (NUXT_DASHBOARD_PROXY_SECRET).
    // See server/routes/api/ob/[...path].ts.
    dashboardInternalUrl: "",
    dashboardProxySecret: "",
    // Server-only: inline each page's stylesheets (server/plugins/inline-critical-css.ts).
    // The plugin reads them from this same server, so it is off on Netlify, where
    // the CDN serves /_nuxt/ and the server function would only render 404 pages
    // for them (and wait on itself). Netlify sets NETLIFY=true in its builds.
    inlineCriticalCss: !process.env.NETLIFY && !process.env.NITRO_PRESET?.startsWith("netlify"),
    public: {
      graphqlUrl: process.env.NUXT_PUBLIC_GRAPHQL_URL,
      // Production origin for canonical/hreflang/sitemap, e.g. https://onebranding.uz
      // (NUXT_PUBLIC_SITE_URL). Empty => the request's own origin is used.
      siteUrl: "",
      // Optional Organization JSON-LD contacts (NUXT_PUBLIC_ORG_PHONE / _EMAIL /
      // _SAME_AS as a comma-separated list of profile URLs, e.g. the Google
      // Business Profile, 2GIS and Yandex Maps pages once they exist).
      orgPhone: "+998935608000",
      orgEmail: "",
      orgSameAs: "",
      // Analytics, off until an ID is set: NUXT_PUBLIC_GA4_ID ("G-...") and
      // NUXT_PUBLIC_YANDEX_METRIKA_ID (digits). See plugins/analytics.client.ts.
      ga4Id: "",
      yandexMetrikaId: "",
      // More tags, off until set: NUXT_PUBLIC_GTM_ID ("GTM-..."),
      // NUXT_PUBLIC_META_PIXEL_ID (digits), NUXT_PUBLIC_GOOGLE_ADS_ID ("AW-...")
      // with NUXT_PUBLIC_GOOGLE_ADS_LEAD_LABEL (the lead conversion's label).
      gtmId: "",
      metaPixelId: "",
      googleAdsId: "",
      googleAdsLeadLabel: "",
      // Cloudflare Turnstile on the request form, off until set
      // (NUXT_PUBLIC_TURNSTILE_SITE_KEY); the dashboard checks the token.
      turnstileSiteKey: "",
      // Ownership checks: NUXT_PUBLIC_GOOGLE_SITE_VERIFICATION,
      // NUXT_PUBLIC_YANDEX_VERIFICATION, NUXT_PUBLIC_BING_SITE_VERIFICATION.
      googleSiteVerification: "",
      yandexVerification: "",
      bingSiteVerification: "",
    },
  },

  image: {
    provider: "ipx",
    domains: imageDomains,
    format: ["webp"],
    ipx: {
      // IPX writes its own cache-control (60s by default for local files),
      // which overrode the /_ipx route rule. CMS uploads carry a content hash and
      // /public images follow the rename-on-change rule, so a year is safe.
      maxAge: 31536000,
      fs: { maxAge: 31536000 },
      http: { maxAge: 31536000 },
    },
  },

  routeRules: {
    "/**": { headers: securityHeaders },
    // English is the default language and lives at "/"; Russian is under "/ru"
    // and Uzbek under "/uz". The English pages used to be under "/en": those
    // links get one 301 to the final URL in server/middleware/legacy-urls.ts.
    ...Object.fromEntries(localePrefixes.flatMap((prefix) => [
      ...cachedPages.map((path) => [
        path === "/" ? prefix || "/" : `${prefix}${path}`,
        splinePages.includes(path) ? { ...pageCache, headers: { "content-security-policy": homeContentSecurityPolicy } } : pageCache,
      ]),
      ...["/services/**", "/projects/**", "/news/**"].map((path) => [`${prefix}${path}`, pageCache]),
    ])),
    "/_ipx/**": {
      headers: longTermImageCacheHeaders,
    },
    "/fonts/**": { headers: publicAssetCacheHeaders },
    "/home/**": { headers: publicAssetCacheHeaders },
    "/logoss/**": { headers: publicAssetCacheHeaders },
    "/General/**": { headers: publicAssetCacheHeaders },
    "/Contacts/**": { headers: publicAssetCacheHeaders },
    // One segment only ("/Costs/*"): "/Costs/**" would also match the /Costs page.
    "/Costs/*": { headers: publicAssetCacheHeaders },
    "/News/*": { headers: publicAssetCacheHeaders },
    "/OneGuarantee/**": { headers: publicAssetCacheHeaders },
    "/header/**": { headers: publicAssetCacheHeaders },
    "/footer/**": { headers: publicAssetCacheHeaders },
    "/globe/**": { headers: publicAssetCacheHeaders },
    // Build-time image copies carry their content hash in the name.
    "/opt/**": { headers: { "cache-control": "public, max-age=31536000, immutable" } },
    "/home/threeLayerLocal/**": {
      headers: longTermImageCacheHeaders,
    },
  },

  nitro: {
    // Ship .br/.gz siblings of text assets (JS, CSS, SVG, JSON, .bin) for the static server.
    compressPublicAssets: { gzip: true, brotli: true },
    // The page cache (pageCache) lives in memory; an LRU bound keeps URLs with
    // random query strings from growing it without limit.
    storage: {
      cache: {
        driver: "lru-cache",
        max: 300,
      },
    },
    devStorage: {
      cache: {
        driver: "memory",
      },
    },
  },

  // Dev tools only in `nuxt dev`; never part of a production build.
  devtools: {
    enabled: process.env.NODE_ENV !== "production",
  },

  sourcemap: {
    client: false,
    server: false,
  },

  devServer: {
    host: frontendHost,
    port: frontendPort,
  },

  vite: {
    build: {
      sourcemap: false,
      modulePreload: {
        polyfill: false,
      },
    },
    server: {
      allowedHosts: viteAllowedHosts,
    },
  },

  i18n: {
    langDir: "locales/",
    locales: [
      { code: "en", language: "en", name: "English", file: "en.json" },
      { code: "ru", language: "ru", name: "Русский", file: "ru.json" },
      { code: "uz", language: "uz", name: "Oʻzbekcha", file: "uz.json" },
    ],
    defaultLocale: "en",
    strategy: "prefix_except_default",

    // No Accept-Language redirect: "/" always serves English, "/ru" Russian
    // and "/uz" Uzbek.
    // The redirect cost every English-language visitor (and Lighthouse/PageSpeed,
    // which browse as en-US) an extra round trip of ~1s on mobile, and Google
    // advises against locale redirects; hreflang and the switcher cover it.
    detectBrowserLanguage: false,

    vueI18n: "../i18n.config.ts",
  },

  hooks: {
    // No <link rel="prefetch"> for lazily imported chunks: the browser fetched
    // them (~150 KB: GSAP, 3D scenes, sliders) while the first screen was still
    // loading. They are requested when a section actually needs them.
    "build:manifest": (manifest) => {
      for (const resource of Object.values(manifest)) resource.prefetch = false;
    },
  },

  // Page changes run as a view transition (document.startViewTransition, as
  // Framer does on orionix.framer.website); the animation is in
  // assets/css/tailwind.css. Browsers without it change pages at once.
  experimental: {
    viewTransition: true,
  },
  // Netlify (the stand-in host, see /netlify.toml) gets a later date: before
  // 2024-05-07 Nitro picks its legacy Netlify preset, whose server needs
  // @netlify/functions and Netlify's retired On-demand Builders.
  compatibilityDate: { default: "2024-04-03", netlify: "2024-05-07" },
})
