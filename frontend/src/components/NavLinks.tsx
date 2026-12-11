"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { NAV, PAGES } from "@/lib/site";

/** Main navigation links inside the floating Overstory pill. */
export function NavLinks() {
  const pathname = usePathname() ?? "";
  return (
    <>
      {NAV.map((key) => {
        const page = PAGES[key];
        const current = pathname === page.path || pathname.startsWith(`${page.path}/`);
        return (
          <Link
            key={key}
            href={page.path}
            aria-current={current ? "page" : undefined}
            data-on={current ? "" : undefined}
            className={current ? "underline decoration-2 underline-offset-4" : undefined}
          >
            {page.label}
          </Link>
        );
      })}
    </>
  );
}
