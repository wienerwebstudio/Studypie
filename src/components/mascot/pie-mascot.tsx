import * as React from "react";
import { cn } from "@/lib/utils";

/**
 * „Pie“ – das StudyPie-Maskottchen: ein Stück Kirschkuchen mit Gesicht und kleinem Herz.
 * Komplett eigenes Design, reine SVG-Pfade (keine fremden Figuren, keine Marken).
 */
export type PieMood = "happy" | "proud" | "sleeping" | "thinking" | "sad";

export const PIE_MOOD_LABELS: Record<PieMood, string> = {
  happy: "Pie freut sich",
  proud: "Pie ist stolz auf dich",
  sleeping: "Pie schläft",
  thinking: "Pie denkt nach",
  sad: "Pie ist ein bisschen traurig",
};

const INK = "#5b1028";
const CRUST_LIGHT = "#fcdfae";
const CRUST = "#f5be6e";
const CRUST_DARK = "#d9954a";
const CHERRY = "#e11d48";
const CHERRY_DARK = "#be123c";
const PINK = "#f472b6";

interface PieMascotProps extends Omit<React.SVGProps<SVGSVGElement>, "children"> {
  mood?: PieMood;
  size?: number | string;
  /** Sanftes Wippen. Wird bei „Bewegung reduzieren“ automatisch deaktiviert. */
  animated?: boolean;
  /** Dekorativ (Standard) → für Screenreader versteckt. Mit `title` wird es ein beschriftetes Bild. */
  title?: string;
}

function Eyes({ mood }: { mood: PieMood }) {
  if (mood === "proud") {
    return (
      <g fill="none" stroke={INK} strokeWidth="4" strokeLinecap="round">
        <path d="M72 99 Q80 89 88 99" />
        <path d="M112 99 Q120 89 128 99" />
      </g>
    );
  }
  if (mood === "sleeping") {
    return (
      <g fill="none" stroke={INK} strokeWidth="3.6" strokeLinecap="round">
        <path d="M72 96 Q80 104 88 96" />
        <path d="M112 96 Q120 104 128 96" />
      </g>
    );
  }
  const dx = mood === "thinking" ? 2.2 : 0;
  const dy = mood === "thinking" ? -2.2 : mood === "sad" ? 1 : 0;
  return (
    <g>
      <ellipse cx={80 + dx} cy={97 + dy} rx="6.6" ry="7.8" fill={INK} />
      <ellipse cx={120 + dx} cy={97 + dy} rx="6.6" ry="7.8" fill={INK} />
      <circle cx={82.4 + dx} cy={93.8 + dy} r="2.5" fill="#fff" />
      <circle cx={122.4 + dx} cy={93.8 + dy} r="2.5" fill="#fff" />
      <circle cx={77.8 + dx} cy={100 + dy} r="1.2" fill="#fff" opacity="0.85" />
      <circle cx={117.8 + dx} cy={100 + dy} r="1.2" fill="#fff" opacity="0.85" />
      {mood === "thinking" ? (
        <path d="M112 82 Q121 76 130 81" fill="none" stroke={INK} strokeWidth="3" strokeLinecap="round" />
      ) : null}
      {mood === "sad" ? (
        <g fill="none" stroke={INK} strokeWidth="3" strokeLinecap="round">
          <path d="M71 86 Q79 82 87 85" />
          <path d="M113 85 Q121 82 129 86" />
        </g>
      ) : null}
    </g>
  );
}

function Mouth({ mood }: { mood: PieMood }) {
  switch (mood) {
    case "proud":
      return (
        <g>
          <path d="M89 106 Q100 126 111 106 Z" fill={INK} stroke={INK} strokeWidth="3" strokeLinejoin="round" />
          <path d="M94.5 113.5 Q100 119.5 105.5 113.5 Q100 110.5 94.5 113.5 Z" fill={PINK} />
        </g>
      );
    case "sleeping":
      return <ellipse cx="100" cy="111" rx="3.4" ry="4" fill={INK} />;
    case "thinking":
      return <path d="M95 111 Q100 107.5 106 110.5" fill="none" stroke={INK} strokeWidth="3.2" strokeLinecap="round" />;
    case "sad":
      return <path d="M93 114 Q100 106 107 114" fill="none" stroke={INK} strokeWidth="3.2" strokeLinecap="round" />;
    default:
      return <path d="M92 107 Q100 118 108 107" fill="none" stroke={INK} strokeWidth="3.4" strokeLinecap="round" />;
  }
}

function Heart({ dim = false }: { dim?: boolean }) {
  return (
    <g transform="translate(157 36) rotate(14)" opacity={dim ? 0.55 : 1}>
      <path
        d="M0 11 C-17 -3 -8 -17 0 -7 C8 -17 17 -3 0 11 Z"
        fill={PINK}
        stroke={CHERRY}
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
      <path d="M-6.5 -5.5 Q-5 -8.5 -2.5 -7.5" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" opacity="0.9" />
    </g>
  );
}

function Sparkle({ x, y, s = 1, color = "#fbbf24" }: { x: number; y: number; s?: number; color?: string }) {
  return (
    <path
      transform={`translate(${x} ${y}) scale(${s})`}
      d="M0 -9 Q1.4 -1.4 9 0 Q1.4 1.4 0 9 Q-1.4 1.4 -9 0 Q-1.4 -1.4 0 -9 Z"
      fill={color}
    />
  );
}

export function PieMascot({ mood = "happy", size = 120, animated = false, title, className, ...props }: PieMascotProps) {
  const decorative = !title;
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 200 200"
      width={size}
      height={size}
      role={decorative ? undefined : "img"}
      aria-hidden={decorative ? true : undefined}
      aria-label={decorative ? undefined : title}
      className={cn("shrink-0 select-none", animated && "animate-pie-bob", className)}
      {...props}
    >
      {/* Schatten */}
      <ellipse cx="100" cy="188" rx="44" ry="6.5" fill={INK} opacity="0.13" />

      {/* Kirschfüllung (Seitenfläche) */}
      <path
        d="M22 74 Q100 60 178 74 L112 176 Q100 191 88 176 Z"
        fill={CHERRY}
        stroke={CHERRY_DARK}
        strokeWidth="3"
        strokeLinejoin="round"
      />
      {/* kleine Kirschen in der Füllung */}
      <circle cx="58" cy="122" r="3.2" fill={CHERRY_DARK} opacity="0.55" />
      <circle cx="143" cy="121" r="3.2" fill={CHERRY_DARK} opacity="0.55" />
      <circle cx="100" cy="181" r="2.6" fill="#fda4af" opacity="0.8" />

      {/* Teigdeckel */}
      <path
        d="M26 62 Q100 48 174 62 L110 162 Q100 176 90 162 Z"
        fill={CRUST_LIGHT}
        stroke={CRUST_DARK}
        strokeWidth="3"
        strokeLinejoin="round"
      />
      {/* Dampfschlitze */}
      <g fill="none" stroke={CRUST_DARK} strokeWidth="2.6" strokeLinecap="round" opacity="0.7">
        <path d="M95 134 L100 142 L105 134" />
        <path d="M97 148 L100 153 L103 148" />
      </g>

      {/* herausquellende Füllung unter dem Rand */}
      <path d="M40 78 Q100 66 160 78" fill="none" stroke={CHERRY} strokeWidth="7" strokeLinecap="round" />
      <path d="M61 76 q-1.5 12 3.5 12 q5 0 3.5 -12 Z" fill={CHERRY} />
      <path d="M134 76 q-1.5 9 3 9 q4.5 0 3 -9 Z" fill={CHERRY} />

      {/* Teigrand */}
      <path d="M32 60 Q100 40 168 60" fill="none" stroke={CRUST_DARK} strokeWidth="33" strokeLinecap="round" />
      <path d="M32 60 Q100 40 168 60" fill="none" stroke={CRUST} strokeWidth="27" strokeLinecap="round" />
      <path d="M36 55 Q100 37 164 55" fill="none" stroke="#fde2b3" strokeWidth="5" strokeLinecap="round" opacity="0.75" />
      <g fill="none" stroke={CRUST_DARK} strokeWidth="3" strokeLinecap="round" opacity="0.75">
        <path d="M54 50 L50 66" />
        <path d="M77 45 L75 61" />
        <path d="M100 43 L100 59" />
        <path d="M123 45 L125 61" />
        <path d="M146 50 L150 66" />
      </g>

      {/* Wangen */}
      <ellipse cx="65" cy="110" rx="8.5" ry="5.4" fill={PINK} opacity={mood === "sad" ? 0.4 : 0.72} />
      <ellipse cx="135" cy="110" rx="8.5" ry="5.4" fill={PINK} opacity={mood === "sad" ? 0.4 : 0.72} />

      <Eyes mood={mood} />
      <Mouth mood={mood} />

      <Heart dim={mood === "sleeping" || mood === "sad"} />

      {mood === "proud" ? (
        <g>
          <Sparkle x={24} y={30} s={1.15} />
          <Sparkle x={184} y={98} s={0.85} color={PINK} />
          <Sparkle x={14} y={112} s={0.65} color={PINK} />
          <Sparkle x={118} y={16} s={0.6} />
        </g>
      ) : null}

      {mood === "sleeping" ? (
        <g fill={INK} fontFamily="Quicksand Variable, Quicksand, system-ui, sans-serif" fontWeight="700">
          <text x="22" y="46" fontSize="22" className={animated ? "animate-zzz" : undefined}>
            z
          </text>
          <text x="38" y="28" fontSize="16" opacity="0.7">
            z
          </text>
        </g>
      ) : null}

      {mood === "thinking" ? (
        <g>
          <circle cx="40" cy="38" r="3.6" fill={PINK} />
          <circle cx="29" cy="26" r="5.2" fill={PINK} />
          <text
            x="9"
            y="20"
            fontSize="20"
            fontWeight="700"
            fill={CHERRY}
            fontFamily="Quicksand Variable, Quicksand, system-ui, sans-serif"
          >
            ?
          </text>
        </g>
      ) : null}

      {mood === "sad" ? (
        <path d="M70 108 q-4.5 8 0 11 q4.5 -3 0 -11 Z" fill="#7dd3fc" stroke="#38bdf8" strokeWidth="1.2" />
      ) : null}
    </svg>
  );
}
