import type { Metadata } from "next";
import { Suspense } from "react";
import CategoryForm from "@/app/components/category-form";
import DeleteButton from "@/app/components/delete-button";
import { cardClass } from "@/app/components/ui";
import { getCategories } from "@/app/lib/dal";
import { removeCategory } from "./actions";

export const metadata: Metadata = { title: "Categories · Penny Wise" };

export default function CategoriesPage() {
  return (
    <main className="flex flex-col gap-6">
      <h1 className="text-2xl font-semibold">Categories</h1>
      <div className={`${cardClass} p-4`}>
        <CategoryForm />
      </div>
      <Suspense fallback={<p className="text-zinc-500">Loading categories…</p>}>
        <CategoryLists />
      </Suspense>
    </main>
  );
}

async function CategoryLists() {
  const categories = await getCategories();
  return (
    <div className="grid gap-6 sm:grid-cols-2">
      {(["expense", "income"] as const).map((type) => {
        const list = categories.filter((c) => c.type === type);
        return (
          <section key={type} className="flex flex-col gap-2">
            <h2 className="text-lg font-semibold capitalize">{type}</h2>
            {list.length === 0 ? (
              <p className="text-zinc-500">None yet.</p>
            ) : (
              <ul className={`${cardClass} divide-y divide-zinc-200 dark:divide-zinc-800`}>
                {list.map((c) => (
                  <li key={c.id} className="flex items-center justify-between gap-3 px-4 py-2">
                    <span>{c.name}</span>
                    <DeleteButton
                      action={removeCategory.bind(null, c.id)}
                      confirmMessage={`Delete “${c.name}”? Its transactions become Uncategorized.`}
                    />
                  </li>
                ))}
              </ul>
            )}
          </section>
        );
      })}
    </div>
  );
}
