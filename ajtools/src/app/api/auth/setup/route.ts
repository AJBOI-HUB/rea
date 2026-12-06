import { NextResponse } from "next/server";
import { createAdmin, adminExists, setSessionCookie } from "@/lib/auth";
import { setupSchema, firstZodError } from "@/lib/validation";
import { checkSameOrigin, errorResponse } from "@/lib/admin-guard";

export async function POST(request: Request) {
  try {
    if (!checkSameOrigin(request)) return errorResponse("Invalid origin", 403);
    if (await adminExists()) return errorResponse("An administrator account already exists. Please sign in.", 409);

    const body = await request.json().catch(() => null);
    const parsed = setupSchema.safeParse(body);
    if (!parsed.success) return errorResponse(firstZodError(parsed.error));

    const admin = await createAdmin(parsed.data.username, parsed.data.password);
    await setSessionCookie(admin.username);
    return NextResponse.json({ ok: true, username: admin.username });
  } catch (error) {
    return errorResponse(error instanceof Error ? error.message : "Setup failed", 500);
  }
}
