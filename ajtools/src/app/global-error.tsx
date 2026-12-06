"use client";

export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="en">
      <body style={{ fontFamily: "system-ui, sans-serif", background: "#fff", color: "#0f172a" }}>
        <main style={{ minHeight: "60vh", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", textAlign: "center", padding: "3rem 1.5rem" }}>
          <h1 style={{ fontSize: "1.75rem", fontWeight: 800 }}>Something went wrong</h1>
          <p style={{ marginTop: "0.5rem", color: "#475569", maxWidth: "28rem" }}>
            AJTOOLS Nigeria hit an unexpected error. Please try again.
          </p>
          <button
            type="button"
            onClick={reset}
            style={{ marginTop: "1.5rem", background: "#2563eb", color: "#fff", border: 0, borderRadius: 12, padding: "0.75rem 1.25rem", fontSize: "0.875rem", fontWeight: 600, cursor: "pointer" }}
          >
            Try again
          </button>
        </main>
      </body>
    </html>
  );
}
