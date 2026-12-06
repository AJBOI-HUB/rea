import { NextResponse } from "next/server";
import { getAdminTools, saveOverride } from "@/lib/tools";
import { TOOL_MAP } from "@/lib/registry";
import { customToolSchema, firstZodError } from "@/lib/validation";
import { checkSameOrigin, errorResponse, isNextResponse, requireAdminApi } from "@/lib/admin-guard";

export async function GET() {
  const auth = await requireAdminApi();
  if (isNextResponse(auth)) return auth;
  return NextResponse.json({ tools: await getAdminTools() });
}

export async function POST(request: Request) {
  const auth = await requireAdminApi();
  if (isNextResponse(auth)) return auth;
  if (!checkSameOrigin(request)) return errorResponse("Invalid origin", 403);

  try {
    const body = await request.json().catch(() => null);
    const parsed = customToolSchema.safeParse(body);
    if (!parsed.success) return errorResponse(firstZodError(parsed.error));

    const { slug } = parsed.data;
    if (TOOL_MAP.has(slug)) return errorResponse("A built-in tool already uses this slug. Choose a different one.", 409);
    const existing = await getAdminTools();
    if (existing.some((t) => t.slug === slug)) return errorResponse("A tool with this slug already exists.", 409);

    await saveOverride(slug, {
      custom: {
        name: parsed.data.name,
        category: parsed.data.category,
        shortDescription: parsed.data.shortDescription,
        externalUrl: parsed.data.externalUrl,
        seoTitle: parsed.data.seoTitle || undefined,
        seoDescription: parsed.data.seoDescription || undefined,
        createdAt: new Date().toISOString(),
      },
      enabled: true,
    });
    return NextResponse.json({ ok: true, slug }, { status: 201 });
  } catch (error) {
    return errorResponse(error instanceof Error ? error.message : "Could not create tool", 500);
  }
}
