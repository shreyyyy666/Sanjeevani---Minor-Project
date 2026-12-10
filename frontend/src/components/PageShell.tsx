import type { ReactNode } from "react";

import { Breadcrumbs } from "@/components/Breadcrumbs";
import type { Crumb } from "@/lib/schema";

/** Inner page frame: breadcrumbs, one h1, a lead paragraph, then content. */
export function PageShell({
  crumbs,
  title,
  lead,
  children,
}: {
  crumbs: Crumb[];
  title: string;
  lead?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="mx-auto max-w-6xl px-4 pt-8 md:px-8">
      <Breadcrumbs items={[{ name: "Home", href: "/" }, ...crumbs]} />
      <header className="grid max-w-[680px] gap-4 pb-12 pt-10">
        <h1 className="heading-3 md:heading-2">{title}</h1>
        {lead && <div className="body-7">{lead}</div>}
      </header>
      {children}
    </div>
  );
}

/** A fact or citation beside the main text. Plain text, grouped by spacing. */
export function MarginNote({ children }: { children: ReactNode }) {
  return <p className="caption-2 text-ink">{children}</p>;
}
