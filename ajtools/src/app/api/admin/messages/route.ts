import { NextResponse } from "next/server";
import { readJson } from "@/lib/store";
import { errorResponse, isNextResponse, requireAdminApi } from "@/lib/admin-guard";

export interface ContactMessage {
  id: string;
  name: string;
  email: string;
  subject: string;
  message: string;
  createdAt: string;
  read: boolean;
}

export async function GET() {
  const auth = await requireAdminApi();
  if (isNextResponse(auth)) return auth;
  const messages = await readJson<ContactMessage[]>("messages.json", []);
  return NextResponse.json({ messages });
}

export function POST() {
  return errorResponse("Use PATCH /api/admin/messages/[id]", 405);
}
