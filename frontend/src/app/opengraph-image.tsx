import { ImageResponse } from "next/og";

export const alt =
  "Sanjeevani: know if your compound is new, and when to file, before you publish. Deep forest backdrop, off-white headline, lime accent.";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/** Social share card in the Overstory Canopy palette. */
export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "72px 80px",
          background: "#0e1a10",
          color: "#edf1e6",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 14, fontSize: 34, color: "#c4dc52", fontWeight: 600 }}>
          Sanjeevani
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 28 }}>
          <div style={{ fontSize: 74, lineHeight: 1.04, color: "#edf1e6", fontWeight: 600, maxWidth: 980 }}>
            Know if your compound is new, and when to file, before you publish.
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 18, fontSize: 28, color: "#a5b09d" }}>
            <div style={{ width: 16, height: 16, borderRadius: 8, background: "#c4dc52" }} />
            Your filing deadline in seconds. Local RDKit, OPSIN, and AiZynthFinder.
          </div>
        </div>
      </div>
    ),
    size,
  );
}
