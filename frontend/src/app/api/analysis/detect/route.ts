import { proxyJson } from "@/lib/proxy-json";

/** Manuscript text in, detected molecules out. */
export async function POST(request: Request) {
  return proxyJson(request, {
    path: "/analysis/detect",
    maxBytes: 400_000,
    timeoutMs: 60_000,
    failureMessage:
      "The analysis service could not read that text. Try again in a minute; your text is still here.",
  });
}
