"use client";

import {
  safeStructureSvg,
  type DetectedMolecule,
  type MoleculeProfile,
} from "@/lib/analysis";

/** A property and its value, with the number set in tabular figures. */
function Property({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="grid gap-0.5">
      <dt className="caption-2">{label}</dt>
      <dd className="body-1 tabular-nums">{value}</dd>
      {note && <dd className="caption-2">{note}</dd>}
    </div>
  );
}

function accessibility(score: number): string {
  if (score < 3) return "straightforward";
  if (score < 5) return "routine";
  if (score < 7) return "demanding";
  return "very hard";
}

/** What is known about the selected molecule. */
export function MoleculePanel({
  molecule,
  profile,
  loading,
  error,
}: {
  molecule: DetectedMolecule | null;
  profile: MoleculeProfile | null;
  loading: boolean;
  error: string | null;
}) {
  if (!molecule) {
    return (
      <section aria-labelledby="molecule" className="card">
        <h2 id="molecule" className="heading-6">
          No molecule selected
        </h2>
        <p className="body-3 mt-2">Pick one from the list to see what is known about it.</p>
      </section>
    );
  }

  const drawing = profile ? safeStructureSvg(profile.svg) : null;

  return (
    <section aria-labelledby="molecule" className="card grid gap-6">
      <div className="grid gap-1">
        <h2 id="molecule" className="heading-5">
          {molecule.name}
        </h2>
        <p className="caption-2 break-all font-mono">{molecule.smiles}</p>
      </div>

      {error && (
        <p role="alert" className="alert body-3">
          {error}
        </p>
      )}

      {loading && (
        <div data-testid="profile-skeleton" aria-hidden="true" className="grid gap-4 md:grid-cols-[1fr_2fr]">
          <div className="skeleton h-40 w-full" />
          <div className="grid grid-cols-2 gap-4">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="skeleton h-12 w-full" />
            ))}
          </div>
        </div>
      )}

      {profile && (
        <div className="grid gap-6 md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
          {drawing && (
            <div
              data-testid="structure-drawing"
              className="structure-drawing grid place-items-center rounded-xl border border-rule bg-cream-raised-2 p-4 text-teal"
              // The SVG is drawn by our own RDKit and checked by
              // safeStructureSvg before it is rendered as markup.
              dangerouslySetInnerHTML={{ __html: drawing }}
            />
          )}

          <dl className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-3">
            <Property label="Formula" value={profile.formula} />
            <Property label="Mass" value={String(profile.molecularWeight)} note="g/mol" />
            <Property label="logP" value={String(profile.logp)} />
            <Property label="TPSA" value={String(profile.tpsa)} note="Å²" />
            <Property label="Donors / acceptors" value={`${profile.hbd} / ${profile.hba}`} />
            <Property label="Rotatable bonds" value={String(profile.rotatableBonds)} />
            <Property
              label="Lipinski"
              value={profile.lipinskiViolations === 0 ? "passes" : `${profile.lipinskiViolations} violations`}
            />
            <Property label="Drug likeness" value={profile.qed.toFixed(2)} note="QED, 0 to 1" />
            <Property
              label="Ease of synthesis"
              value={profile.saScore.toFixed(1)}
              note={`${accessibility(profile.saScore)}, 1 to 10`}
            />
          </dl>
        </div>
      )}

      {profile && (
        <div className="rule-top grid gap-2 pt-4">
          <p className="caption-2 break-all">
            <span className="title-4">InChIKey</span> <span className="font-mono">{profile.inchikey}</span>
          </p>
          {profile.hadSalt && (
            <p className="caption-2">
              Counter ions were stripped before analysis: {profile.strippedFragments.join(", ")}. Under Section
              3(d) a new salt of a known drug needs evidence of better therapeutic efficacy.
            </p>
          )}
          <p className="caption-2">Found in the text as: “{molecule.evidence}”</p>
        </div>
      )}
    </section>
  );
}
