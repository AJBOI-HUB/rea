import { NextResponse } from "next/server";
import { getAdminTools, removeOverride, saveOverride } from "@/lib/tools";
import { TOOL_MAP } from "@/lib/registry";
import { toolPatchSchema, firstZodError } from "@/lib/validation";
import { checkSameOrigin, errorResponse, isNextResponse, requireAdminApi } from "@/lib/admin-guard";

type Params = Promise<{ slug: string }>;

export async function PATCH(request: Request, { params }: { params: Params }) {
  const auth = await requireAdminApi();
  if (isNextResponse(auth)) return auth;
  if (!checkSameOrigin(request)) return errorResponse("Invalid origin", 403);

  const { slug } = await params;
  try {
    const body = await request.json().catch(() => null);
    const parsed = toolPatchSchema.safeParse(body);
    if (!parsed.success) return errorResponse(firstZodError(parsed.error));

    const known = TOOL_MAP.has(slug) || (await getAdminTools()).some((t) => t.slug === slug);
    if (!known) return errorResponse("Tool not found", 404);

    await saveOverride(slug, parsed.data);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return errorResponse(error instanceof Error ? error.message : "Could not update tool", 500);
  }
}

export async function DELETE(request: Request, { params }: { params: Params }) {
  const auth = await requireAdminApi();
  if (isNextResponse(auth)) return auth;
  if (!checkSameOrigin(request)) return errorResponse("Invalid origin", 403);

  const { slug } = await params;
  try {
    if (TOOL_MAP.has(slug)) {
      // Built-in tool: soft-delete (registry code remains, page is removed)
      await saveOverride(slug, { deleted: true, enabled: false });
      return NextResponse.json({ ok: true });
    }
    const custom = (await getAdminTools()).find((t) => t.slug === slug);
    if (!custom) return errorResponse("Tool not found", 404);
    if (custom.isCustom) {
      await removeOverride(slug); // admin-created link tools are removed entirely
      return NextResponse.json({ ok: true });
    }
    return errorResponse("Tool not found", 404);
  } catch (error) {
    return errorResponse(error instanceof Error ? error.message : "Could not delete tool", 500);
  }
}
