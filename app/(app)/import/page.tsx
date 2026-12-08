import type { Metadata } from "next";
import { Suspense } from "react";
import ImportHistory from "@/app/components/import/import-history";
import ImportWizard from "@/app/components/import/import-wizard";
import { getAccounts, getCategories, getImportHistory } from "@/app/lib/dal";

export const metadata: Metadata = { title: "Import · Penny Wise" };

export default function ImportPage() {
  return (
    <main className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold">Import transactions</h1>
        <p className="text-zinc-500">
          Upload a CSV statement from your bank, paste rows from a
          spreadsheet, or type several transactions at once. Nothing is saved
          until you confirm.
        </p>
      </div>
      <Suspense fallback={<p className="text-zinc-500">Loading…</p>}>
        <Importer />
      </Suspense>
      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">Recent imports</h2>
        <Suspense fallback={<p className="text-zinc-500">Loading…</p>}>
          <History />
        </Suspense>
      </section>
    </main>
  );
}

async function Importer() {
  const [accounts, categories] = await Promise.all([getAccounts(), getCategories()]);
  return <ImportWizard accounts={accounts} categories={categories} />;
}

async function History() {
  return <ImportHistory entries={await getImportHistory()} />;
}
