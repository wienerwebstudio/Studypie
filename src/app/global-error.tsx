"use client";

export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="de">
      <body
        style={{
          margin: 0,
          minHeight: "100dvh",
          display: "grid",
          placeItems: "center",
          background: "#fff0f5",
          color: "#7f1d3a",
          fontFamily: "system-ui, sans-serif",
          padding: "1.5rem",
          textAlign: "center",
        }}
      >
        <div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/icons/pie-sad.svg" alt="" width={120} height={120} />
          <h1 style={{ fontSize: "1.4rem", margin: "0.5rem 0" }}>Ups, da ist etwas schiefgegangen</h1>
          <p style={{ margin: "0 0 1.25rem", opacity: 0.85 }}>Bitte lade die Seite neu. Deine Daten sind sicher.</p>
          <button
            onClick={reset}
            style={{
              background: "#e11d48",
              color: "#fff",
              border: 0,
              borderRadius: "1rem",
              padding: "0.75rem 1.5rem",
              fontWeight: 700,
              fontSize: "1rem",
              cursor: "pointer",
            }}
          >
            Neu laden
          </button>
        </div>
      </body>
    </html>
  );
}
