"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ChevronDown, ChevronUp, Mail, Trash2 } from "lucide-react";
import { AdminButton } from "./ui";

interface Message {
  id: string;
  name: string;
  email: string;
  subject: string;
  message: string;
  createdAt: string;
  read: boolean;
}

export default function MessagesManager({ messages }: { messages: Message[] }) {
  const router = useRouter();
  const [openId, setOpenId] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");

  async function setRead(id: string, read: boolean) {
    setBusy(id);
    setError("");
    const response = await fetch(`/api/admin/messages/${encodeURIComponent(id)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ read }),
    });
    setBusy(null);
    if (!response.ok) {
      setError("Could not update the message.");
      return;
    }
    router.refresh();
  }

  async function remove(id: string) {
    if (!confirm("Delete this message permanently?")) return;
    setBusy(id);
    setError("");
    const response = await fetch(`/api/admin/messages/${encodeURIComponent(id)}`, { method: "DELETE" });
    setBusy(null);
    if (!response.ok) {
      setError("Could not delete the message.");
      return;
    }
    router.refresh();
  }

  if (messages.length === 0) {
    return <p className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">No messages yet. Submissions from the contact page appear here.</p>;
  }

  return (
    <div className="space-y-3">
      {error && <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-700" role="alert">{error}</p>}
      {messages.map((message) => (
        <div key={message.id} className={`rounded-2xl border bg-white p-5 ${message.read ? "border-slate-200" : "border-blue-300"}`}>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-2 font-bold text-navy-950">
                {!message.read && <span className="h-2 w-2 shrink-0 rounded-full bg-blue-600" aria-label="Unread" />}
                {message.subject}
              </p>
              <p className="mt-1 text-sm text-slate-500">
                {message.name} · <a href={`mailto:${message.email}`} className="text-blue-600 hover:text-blue-700">{message.email}</a> ·{" "}
                <time dateTime={message.createdAt}>{new Date(message.createdAt).toLocaleString("en-NG")}</time>
              </p>
            </div>
            <div className="flex shrink-0 gap-1.5">
              <AdminButton variant="secondary" onClick={() => setRead(message.id, !message.read)}>
                {message.read ? "Mark unread" : "Mark read"}
              </AdminButton>
              <a
                href={`mailto:${message.email}?subject=${encodeURIComponent(`Re: ${message.subject}`)}`}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-navy-950 transition hover:border-blue-400"
              >
                <Mail className="h-4 w-4" aria-hidden="true" /> Reply
              </a>
              <button
                type="button"
                onClick={() => remove(message.id)}
                className="rounded-lg p-2.5 text-red-500 transition hover:bg-red-50"
                aria-label="Delete message"
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => setOpenId((cur) => (cur === message.id ? null : message.id))}
                className="rounded-lg p-2.5 text-slate-500 transition hover:bg-slate-100"
                aria-expanded={openId === message.id}
                aria-label="Toggle message body"
              >
                {openId === message.id ? <ChevronUp className="h-4 w-4" aria-hidden="true" /> : <ChevronDown className="h-4 w-4" aria-hidden="true" />}
              </button>
            </div>
          </div>
          {openId === message.id && (
            <p className="mt-4 whitespace-pre-wrap rounded-xl bg-slate-50 p-4 text-sm leading-relaxed text-slate-700">{message.message}</p>
          )}
        </div>
      ))}
    </div>
  );
}
