import { getAdminCategories } from "@/lib/tools";
import CategoriesManager from "@/components/admin/CategoriesManager";

export const dynamic = "force-dynamic";

export default async function AdminCategoriesPage() {
  const categories = await getAdminCategories();
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-navy-950">Categories</h1>
        <p className="mt-1 text-sm text-slate-500">Rename categories, edit descriptions, add or remove collections.</p>
      </div>
      <CategoriesManager categories={categories} />
    </div>
  );
}
