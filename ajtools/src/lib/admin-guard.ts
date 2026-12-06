import { NextResponse } from "next/server";
import { getAdminSession } from "./auth";

/**
 * Server-side authorization for every admin API route.
 * Returns either the session payload or a 401 NextResponse.
 */
export async function requireAdminApi(): Promise<{ username: string } | NextResponse> {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized — please sign in to the admin dashboard." }, { status: 401 });
  }
  return { username: session };
}

/** Basic CSRF protection: state-changing requests must come from this origin. */
export function checkSameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return true; // non-browser client; session cookie is still required
  try {
    const host = request.headers.get("host");
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

export function isNextResponse(value: unknown): value is NextResponse {
  return value instanceof NextResponse;
}

export function clientIp(request: Request): string {
  return (
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip") ||
    "local"
  );
}

export function errorResponse(message: string, status = 400): NextResponse {
  return NextResponse.json({ error: message }, { status });
}
