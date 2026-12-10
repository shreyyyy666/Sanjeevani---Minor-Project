/**
 * Comparison of filing a provisional before publishing versus publishing first,
 * on a 12-month scale under Section 31 of the Patents Act, 1970.
 */
export function GraceTimeline() {
  return (
    <figure className="card grid gap-8">
      <figcaption className="sr-only">
        Comparison: filing a provisional first keeps a 12 month window for India and abroad. Publishing in a journal
        first leaves no grace period in India and none abroad.
      </figcaption>

      <Row
        title="File a provisional, then publish"
        verdict="12 months to complete, in India and abroad"
        tone="good"
        markers={[
          { at: 0, label: "Provisional filed" },
          { at: 15, label: "Paper published" },
          { at: 100, label: "Complete specification due" },
        ]}
      />
      <Row
        title="Publish in a journal first"
        verdict="No grace period: novelty lost on publication day"
        tone="bad"
        markers={[{ at: 0, label: "Paper published" }]}
      />

      <div className="caption-2 flex justify-between tabular-nums" aria-hidden="true">
        <span>Month 0</span>
        <span>Month 6</span>
        <span>Month 12</span>
      </div>
    </figure>
  );
}

function Row({
  title,
  verdict,
  tone,
  markers,
}: {
  title: string;
  verdict: string;
  tone: "good" | "bad";
  markers: { at: number; label: string }[];
}) {
  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <h3 className="heading-6">{title}</h3>
        <p className={tone === "good" ? "body-1 text-accent-ink" : "body-1 text-danger"}>{verdict}</p>
      </div>
      <div className="relative h-10" aria-hidden="true">
        <div className="absolute inset-x-0 top-1/2 h-px -translate-y-1/2 bg-line" />
        {tone === "good" && (
          <div className="timeline-window absolute left-0 top-1/2 h-2 w-full origin-left -translate-y-1/2 rounded-full bg-soft" />
        )}
        {markers.map((m) => (
          <span
            key={m.label}
            className="absolute top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-card bg-accent"
            style={{ left: `${m.at}%` }}
          />
        ))}
      </div>
      <ul className="caption-2 flex flex-wrap gap-x-6 gap-y-1">
        {markers.map((m) => (
          <li key={m.label}>{m.label}</li>
        ))}
      </ul>
    </div>
  );
}
