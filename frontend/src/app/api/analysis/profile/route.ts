import { proxyJson } from "@/lib/proxy-json";

/** One structure in, its identity and properties out. */
export async function POST(request: Request) {
  return proxyJson(request, {
    path: "/analysis/profile",
    maxBytes: 8_192,
    timeoutMs: 30_000,
    failureMessage: "The analysis service could not profile that structure. Try again in a minute.",
  });
}
