import Link from "next/link";
import { Suspense } from "react";
import NavLinks, { NavList } from "@/app/components/nav-links";
import SignOutButton from "@/app/components/sign-out-button";

export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-6 px-4 py-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <Link href="/transactions" className="text-xl font-semibold">
          🪙 Penny Wise
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          <Suspense fallback={<NavList />}>
            <NavLinks />
          </Suspense>
          <SignOutButton />
        </div>
      </header>
      {children}
    </div>
  );
}
