import { NextResponse } from "next/server";
import { addCustomCategory, getAdminCategories } from "@/lib/tools";
import { categorySchema, firstZodError } from "@/lib/validation";
import { checkSameOrigin, errorResponse, isNextResponse, requireAdminApi } from "@/lib/admin-guard";

export async function GET() {
  const auth = await requireAdminApi();
  if (isNextResponse(auth)) return auth;
  return NextResponse.json({ categories: await getAdminCategories() });
}

export async function POST(request: Request) {
  const auth = await requireAdminApi();
  if (isNextResponse(auth)) return auth;
  if (!checkSameOrigin(request)) return errorResponse("Invalid origin", 403);

  try {
    const body = await request.json().catch(() => null);
    const parsed = categorySchema.safeParse(body);
    if (!parsed.success) return errorResponse(firstZodError(parsed.error));

    const slug = await addCustomCategory(parsed.data.name, parsed.data.description ?? "", parsed.data.icon ?? "Folder");
    return NextResponse.json({ ok: true, slug }, { status: 201 });
  } catch (error) {
    return errorResponse(error instanceof Error ? error.message : "Could not create category", 500);
  }
}
