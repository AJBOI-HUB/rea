import { NextResponse } from "next/server";
import { readJson, writeJson } from "@/lib/store";
import { messagePatchSchema, firstZodError } from "@/lib/validation";
import { checkSameOrigin, errorResponse, isNextResponse, requireAdminApi } from "@/lib/admin-guard";

interface ContactMessage {
  id: string;
  name: string;
  email: string;
  subject: string;
  message: string;
  createdAt: string;
  read: boolean;
}

type Params = Promise<{ id: string }>;

export async function PATCH(request: Request, { params }: { params: Params }) {
  const auth = await requireAdminApi();
  if (isNextResponse(auth)) return auth;
  if (!checkSameOrigin(request)) return errorResponse("Invalid origin", 403);

  const { id } = await params;
  try {
    const body = await request.json().catch(() => null);
    const parsed = messagePatchSchema.safeParse(body);
    if (!parsed.success) return errorResponse(firstZodError(parsed.error));

    const messages = await readJson<ContactMessage[]>("messages.json", []);
    const target = messages.find((m) => m.id === id);
    if (!target) return errorResponse("Message not found", 404);
    target.read = parsed.data.read;
    await writeJson("messages.json", messages);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return errorResponse(error instanceof Error ? error.message : "Could not update message", 500);
  }
}

export async function DELETE(request: Request, { params }: { params: Params }) {
  const auth = await requireAdminApi();
  if (isNextResponse(auth)) return auth;
  if (!checkSameOrigin(request)) return errorResponse("Invalid origin", 403);

  const { id } = await params;
  try {
    const messages = await readJson<ContactMessage[]>("messages.json", []);
    const next = messages.filter((m) => m.id !== id);
    if (next.length === messages.length) return errorResponse("Message not found", 404);
    await writeJson("messages.json", next);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return errorResponse(error instanceof Error ? error.message : "Could not delete message", 500);
  }
}
