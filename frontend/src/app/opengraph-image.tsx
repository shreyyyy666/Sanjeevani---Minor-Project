import { ImageResponse } from "next/og";

export const alt =
  "Sanjeevani: know if your compound is new, and when to file, before you publish. Cream background, teal headline, pink deadline marker.";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/** Social share card, in the site's own palette, flat colours only. */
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
          background: "#f8dbc1",
          color: "#014148",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ fontSize: 34, color: "#1d646c", fontWeight: 600 }}>Sanjeevani</div>
        <div style={{ display: "flex", flexDirection: "column", gap: 28 }}>
          <div style={{ fontSize: 76, lineHeight: 1.04, color: "#1d646c", fontWeight: 600, maxWidth: 980 }}>
            Know if your compound is new, and when to file, before you publish.
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 18, fontSize: 30, fontFamily: "sans-serif" }}>
            <div style={{ width: 18, height: 18, borderRadius: 9, background: "#ea4f88" }} />
            Your filing deadline in seconds. A full prior art report in two working days.
          </div>
        </div>
      </div>
    ),
    size,
  );
}
