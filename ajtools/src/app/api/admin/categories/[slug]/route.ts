import { NextResponse } from "next/server";
import { deleteCategory, getAdminCategories, saveCategoryOverride, updateCustomCategory } from "@/lib/tools";
import { categorySchema, firstZodError } from "@/lib/validation";
import { checkSameOrigin, errorResponse, isNextResponse, requireAdminApi } from "@/lib/admin-guard";

type Params = Promise<{ slug: string }>;

export async function PATCH(request: Request, { params }: { params: Params }) {
  const auth = await requireAdminApi();
  if (isNextResponse(auth)) return auth;
  if (!checkSameOrigin(request)) return errorResponse("Invalid origin", 403);

  const { slug } = await params;
  try {
    const body = await request.json().catch(() => null);
    const parsed = categorySchema.safeParse(body);
    if (!parsed.success) return errorResponse(firstZodError(parsed.error));

    const categories = await getAdminCategories();
    const target = categories.find((c) => c.slug === slug);
    if (!target) return errorResponse("Category not found", 404);

    if (target.isCustom) {
      await updateCustomCategory(slug, {
        name: parsed.data.name,
        description: parsed.data.description ?? "",
        icon: parsed.data.icon ?? "Folder",
      });
    } else {
      await saveCategoryOverride(slug, {
        name: parsed.data.name,
        description: parsed.data.description ?? "",
        icon: parsed.data.icon ?? "Folder",
      });
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    return errorResponse(error instanceof Error ? error.message : "Could not update category", 500);
  }
}

export async function DELETE(request: Request, { params }: { params: Params }) {
  const auth = await requireAdminApi();
  if (isNextResponse(auth)) return auth;
  if (!checkSameOrigin(request)) return errorResponse("Invalid origin", 403);

  const { slug } = await params;
  try {
    const result = await deleteCategory(slug);
    if (!result.ok) return errorResponse(result.error ?? "Could not delete category", 409);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return errorResponse(error instanceof Error ? error.message : "Could not delete category", 500);
  }
}
