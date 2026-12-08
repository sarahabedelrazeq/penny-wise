"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const links = [
  { href: "/dashboard", label: "Dashboard" },
  { href: "/transactions", label: "Transactions" },
  { href: "/receipts", label: "Receipts" },
  { href: "/accounts", label: "Accounts" },
  { href: "/categories", label: "Categories" },
  { href: "/import", label: "Import" },
];

/** Plain links; used as the fallback while the current path is unknown. */
export function NavList({ pathname }: { pathname?: string }) {
  return (
    <nav className="flex flex-wrap gap-1">
      {links.map(({ href, label }) => {
        const active = pathname?.startsWith(href) ?? false;
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={`rounded-lg px-3 py-1.5 text-sm ${
              active
                ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900"
                : "hover:bg-zinc-100 dark:hover:bg-zinc-800"
            }`}
          >
            {label}
          </Link>
        );
      })}
    </nav>
  );
}

/** Highlights the current section. */
export default function NavLinks() {
  return <NavList pathname={usePathname()} />;
}
