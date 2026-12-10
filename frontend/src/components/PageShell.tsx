import type { ReactNode } from "react";

import { Breadcrumbs } from "@/components/Breadcrumbs";
import type { Crumb } from "@/lib/schema";

/**
 * Inner page frame: subtle canopy-exit horizon gradient header, breadcrumbs,
 * one h1, lead paragraph, and main page body.
 */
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
    <div className="pb-20">
      <div className="page-hero-mist pt-28 pb-10 md:pt-32 md:pb-12">
        <div className="ovs-wrap">
          <Breadcrumbs items={[{ name: "Home", href: "/" }, ...crumbs]} />
          <header className="grid max-w-[740px] gap-4 pt-8">
            <h1 className="heading-2">{title}</h1>
            {lead && <div className="body-7 text-ink2">{lead}</div>}
          </header>
        </div>
      </div>
      <div className="ovs-wrap pt-8">{children}</div>
    </div>
  );
}

/** A fact or citation beside the main text. Plain text, grouped by spacing. */
export function MarginNote({ children }: { children: ReactNode }) {
  return <p className="caption-2">{children}</p>;
}
