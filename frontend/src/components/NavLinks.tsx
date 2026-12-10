"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { NAV, PAGES } from "@/lib/site";

/** Main navigation links, with the current page marked. */
export function NavLinks() {
  const pathname = usePathname() ?? "";
  return (
    <ul className="flex items-center gap-1">
      {NAV.map((key) => {
        const page = PAGES[key];
        const current = pathname === page.path || pathname.startsWith(`${page.path}/`);
        return (
          <li key={key}>
            <Link
              href={page.path}
              aria-current={current ? "page" : undefined}
              className={`title-4 block rounded-lg px-3 py-2 transition-colors duration-300 ease-base hover:bg-cream-raised-2 ${
                current
                  ? "text-ink underline decoration-pink decoration-2 underline-offset-8"
                  : "text-ink no-underline"
              }`}
            >
              {page.label}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
