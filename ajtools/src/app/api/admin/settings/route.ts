import { NextResponse } from "next/server";
import { getSiteConfig, saveSiteConfig, type SiteConfig } from "@/lib/site";
import { settingsSchema, firstZodError } from "@/lib/validation";
import { checkSameOrigin, errorResponse, isNextResponse, requireAdminApi } from "@/lib/admin-guard";

export async function GET() {
  const auth = await requireAdminApi();
  if (isNextResponse(auth)) return auth;
  return NextResponse.json({ settings: await getSiteConfig() });
}

export async function PATCH(request: Request) {
  const auth = await requireAdminApi();
  if (isNextResponse(auth)) return auth;
  if (!checkSameOrigin(request)) return errorResponse("Invalid origin", 403);

  try {
    const body = await request.json().catch(() => null);
    const parsed = settingsSchema.safeParse(body);
    if (!parsed.success) return errorResponse(firstZodError(parsed.error));

    await saveSiteConfig(parsed.data as Partial<SiteConfig>);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return errorResponse(error instanceof Error ? error.message : "Could not save settings", 500);
  }
}
