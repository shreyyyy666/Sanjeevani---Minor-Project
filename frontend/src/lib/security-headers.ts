/**
 * Response headers for every route.
 *
 * Known gap: script-src allows 'unsafe-inline', because the site is
 * statically prerendered and Next.js inlines its bootstrap scripts. A
 * nonce-based CSP needs every page rendered per request. Logged in
 * docs/memory.md under security findings.
 */
const isDev = process.env.NODE_ENV === "development";

const GA = "https://www.googletagmanager.com";
const GA_CONNECT = [
  "https://www.google-analytics.com",
  "https://*.google-analytics.com",
  "https://*.analytics.google.com",
  GA,
];

const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""} ${GA}`,
  "style-src 'self' 'unsafe-inline'",
  `img-src 'self' data: blob: ${GA} https://www.google-analytics.com`,
  "font-src 'self'",
  `connect-src 'self' ${GA_CONNECT.join(" ")}`,
  "frame-ancestors 'none'",
  "frame-src 'none'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  ...(isDev ? [] : ["upgrade-insecure-requests"]),
].join("; ");

export const securityHeaders: { key: string; value: string }[] = [
  { key: "Content-Security-Policy", value: csp },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()",
  },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
];
