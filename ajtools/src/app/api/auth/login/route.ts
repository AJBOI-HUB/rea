import { NextResponse } from "next/server";
import {
  adminExists,
  clearLoginFailures,
  getAdmin,
  isLoginLocked,
  recordLoginFailure,
  setSessionCookie,
  verifyPassword,
} from "@/lib/auth";
import { loginSchema } from "@/lib/validation";
import { checkSameOrigin, clientIp, errorResponse } from "@/lib/admin-guard";

export async function POST(request: Request) {
  try {
    if (!checkSameOrigin(request)) return errorResponse("Invalid origin", 403);
    if (!(await adminExists())) return errorResponse("No administrator account exists yet. Complete setup first.", 409);

    const key = clientIp(request);
    const lockedFor = isLoginLocked(key);
    if (lockedFor > 0) {
      return errorResponse(`Too many failed attempts. Try again in ${Math.ceil(lockedFor / 60)} minute(s).`, 429);
    }

    const body = await request.json().catch(() => null);
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) return errorResponse("Enter your username and password.");

    const admin = await getAdmin();
    if (!admin || admin.username !== parsed.data.username || !verifyPassword(parsed.data.password, admin.passwordHash)) {
      recordLoginFailure(key);
      return errorResponse("Incorrect username or password.", 401);
    }

    clearLoginFailures(key);
    await setSessionCookie(admin.username);
    return NextResponse.json({ ok: true });
  } catch {
    return errorResponse("Login failed", 500);
  }
}
