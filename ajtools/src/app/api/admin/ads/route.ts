import { NextResponse } from "next/server";
import { getSiteConfig, saveSiteConfig } from "@/lib/site";
import { adsSchema, firstZodError } from "@/lib/validation";
import { checkSameOrigin, errorResponse, isNextResponse, requireAdminApi } from "@/lib/admin-guard";

export async function GET() {
  const auth = await requireAdminApi();
  if (isNextResponse(auth)) return auth;
  const config = await getSiteConfig();
  return NextResponse.json({ ads: config.ads });
}

export async function PATCH(request: Request) {
  const auth = await requireAdminApi();
  if (isNextResponse(auth)) return auth;
  if (!checkSameOrigin(request)) return errorResponse("Invalid origin", 403);

  try {
    const body = await request.json().catch(() => null);
    const parsed = adsSchema.safeParse(body);
    if (!parsed.success) return errorResponse(firstZodError(parsed.error));

    await saveSiteConfig({ ads: parsed.data });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return errorResponse(error instanceof Error ? error.message : "Could not save ad configuration", 500);
  }
}
