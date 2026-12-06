import { NextResponse } from "next/server";
import { writeJson, readJson, newId } from "@/lib/store";
import { contactSchema, firstZodError } from "@/lib/validation";
import { checkSameOrigin, errorResponse } from "@/lib/admin-guard";

export interface ContactMessage {
  id: string;
  name: string;
  email: string;
  subject: string;
  message: string;
  createdAt: string;
  read: boolean;
}

const MESSAGES_FILE = "messages.json";

export async function POST(request: Request) {
  try {
    if (!checkSameOrigin(request)) return errorResponse("Invalid origin", 403);

    const body = await request.json().catch(() => null);

    // Honeypot: bots that fill the hidden field get a silent success.
    if (body && typeof body === "object" && (body as Record<string, unknown>).website) {
      return NextResponse.json({ ok: true });
    }

    const parsed = contactSchema.safeParse(body);
    if (!parsed.success) return errorResponse(firstZodError(parsed.error));

    const messages = await readJson<ContactMessage[]>(MESSAGES_FILE, []);
    messages.unshift({
      id: newId(),
      name: parsed.data.name,
      email: parsed.data.email,
      subject: parsed.data.subject,
      message: parsed.data.message,
      createdAt: new Date().toISOString(),
      read: false,
    });
    await writeJson(MESSAGES_FILE, messages.slice(0, 500));

    return NextResponse.json({ ok: true }, { status: 201 });
  } catch {
    return errorResponse("Could not send your message. Please try again.", 500);
  }
}
