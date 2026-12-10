import { proxyJson } from "@/lib/proxy-json";

/** One structure in, candidate synthesis routes and their feasibility out. */
export async function POST(request: Request) {
  return proxyJson(request, {
    path: "/analysis/routes",
    maxBytes: 8_192,
    // Retrosynthesis is a search; it is allowed to take a while.
    timeoutMs: 150_000,
    failureMessage: "The route search could not be reached. Try again in a minute.",
  });
}
