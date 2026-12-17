"use client";

import { useEffect, useRef, useState } from "react";

const EVENT_NAME = "studypie:celebrate";

export type CelebrationKind = "hearts" | "confetti";

/** Löst die dezente Erfolgs-Animation aus (wird ignoriert, wenn in den Einstellungen abgeschaltet). */
export function celebrate(kind: CelebrationKind = "hearts"): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent<CelebrationKind>(EVENT_NAME, { detail: kind }));
}

interface Piece {
  id: number;
  left: number;
  delay: number;
  duration: number;
  size: number;
  drift: number;
  rotate: number;
  color: string;
  heart: boolean;
}

const COLORS = ["#f472b6", "#e11d48", "#fbcfe8", "#fb7185", "#f5be6e", "#fda4af"];

function createPieces(kind: CelebrationKind, seed: number): Piece[] {
  const count = kind === "confetti" ? 34 : 16;
  return Array.from({ length: count }, (_, index) => {
    // kleine deterministische Streuung – reicht für die Optik völlig
    const r = (n: number) => {
      const x = Math.sin((seed + index * 13.37) * (n + 1) * 12.9898) * 43758.5453;
      return x - Math.floor(x);
    };
    return {
      id: seed * 100 + index,
      left: 4 + r(1) * 92,
      delay: r(2) * 0.45,
      duration: 1.5 + r(3) * 1.1,
      size: kind === "confetti" ? 8 + r(4) * 8 : 16 + r(4) * 14,
      drift: (r(5) - 0.5) * 120,
      rotate: (r(6) - 0.5) * 540,
      color: COLORS[Math.floor(r(7) * COLORS.length)] ?? "#f472b6",
      heart: kind === "hearts" || r(8) > 0.6,
    };
  });
}

export function Celebration({ enabled }: { enabled: boolean }) {
  const [burst, setBurst] = useState<{ kind: CelebrationKind; seed: number } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const counter = useRef(0);

  useEffect(() => {
    if (!enabled) return;
    const onCelebrate = (event: Event) => {
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      const kind = (event as CustomEvent<CelebrationKind>).detail ?? "hearts";
      counter.current += 1;
      setBurst({ kind, seed: counter.current });
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => setBurst(null), 3200);
    };
    window.addEventListener(EVENT_NAME, onCelebrate);
    return () => {
      window.removeEventListener(EVENT_NAME, onCelebrate);
      if (timer.current) clearTimeout(timer.current);
    };
  }, [enabled]);

  if (!enabled || !burst) return null;
  const pieces = createPieces(burst.kind, burst.seed);

  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-[70] overflow-hidden">
      {pieces.map((piece) => (
        <span
          key={piece.id}
          className="celebration-piece absolute"
          style={
            {
              left: `${piece.left}%`,
              bottom: burst.kind === "hearts" ? "-40px" : undefined,
              top: burst.kind === "confetti" ? "-30px" : undefined,
              width: piece.size,
              height: piece.size,
              animationName: burst.kind === "hearts" ? "celebrate-rise" : "celebrate-fall",
              animationDuration: `${piece.duration}s`,
              animationDelay: `${piece.delay}s`,
              "--drift": `${piece.drift}px`,
              "--rotate": `${piece.rotate}deg`,
            } as React.CSSProperties
          }
        >
          {piece.heart ? (
            <svg viewBox="0 0 24 24" width="100%" height="100%">
              <path
                d="M12 21s-7.5-4.6-10-9.3C.3 8.300 2 4.500 5.600 4.100 7.900 3.800 10 5 12 7.300 14 5 16.100 3.800 18.400 4.100 22 4.500 23.700 8.300 22 11.700 19.500 16.400 12 21 12 21z"
                fill={piece.color}
              />
            </svg>
          ) : (
            <span className="block size-full rounded-[3px]" style={{ background: piece.color }} />
          )}
        </span>
      ))}
    </div>
  );
}
