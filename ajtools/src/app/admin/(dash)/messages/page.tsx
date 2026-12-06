import { readJson } from "@/lib/store";
import type { ContactMessage } from "@/app/api/contact/route";
import MessagesManager from "@/components/admin/MessagesManager";

export const dynamic = "force-dynamic";

export default async function AdminMessagesPage() {
  const messages = await readJson<ContactMessage[]>("messages.json", []);
  const unread = messages.filter((m) => !m.read).length;
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-navy-950">Contact messages</h1>
        <p className="mt-1 text-sm text-slate-500">
          {messages.length} message{messages.length === 1 ? "" : "s"} · {unread} unread
        </p>
      </div>
      <MessagesManager messages={messages} />
    </div>
  );
}
