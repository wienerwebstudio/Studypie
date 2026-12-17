"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Pause, Play, RotateCcw, SkipForward } from "lucide-react";
import { toast } from "sonner";
import { celebrate } from "@/components/celebration";
import { PieMascot } from "@/components/mascot/pie-mascot";
import { Button } from "@/components/ui/button";
import { Label, Select } from "@/components/ui/input";
import type { ActivityResult } from "@/lib/activity";
import { postJson } from "@/lib/extract/browser";
import { cn, formatDuration } from "@/lib/utils";

type Phase = "focus" | "break";
type Status = "idle" | "running" | "paused";

interface TimerState {
  phase: Phase;
  status: Status;
  /** Zeitpunkt (ms), an dem die laufende Phase endet */
  endsAt: number | null;
  /** Restzeit in ms, wenn pausiert oder noch nicht gestartet */
  remainingMs: number;
  subjectId: string;
  rounds: number;
}

interface PomodoroProps {
  workMinutes: number;
  breakMinutes: number;
  subjects: Array<{ id: string; name: string; emoji: string }>;
}

const STORAGE_KEY = "studypie-pomodoro";

function loadState(workMs: number): TimerState {
  const fallback: TimerState = { phase: "focus", status: "idle", endsAt: null, remainingMs: workMs, subjectId: "", rounds: 0 };
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const saved = JSON.parse(raw) as Partial<TimerState>;
    if ((saved.phase !== "focus" && saved.phase !== "break") || typeof saved.remainingMs !== "number") return fallback;
    return {
      phase: saved.phase,
      status: saved.status === "running" || saved.status === "paused" ? saved.status : "idle",
      endsAt: typeof saved.endsAt === "number" ? saved.endsAt : null,
      remainingMs: saved.remainingMs,
      subjectId: typeof saved.subjectId === "string" ? saved.subjectId : "",
      rounds: typeof saved.rounds === "number" ? saved.rounds : 0,
    };
  } catch {
    return fallback;
  }
}

/** Kuchenstück-Pfad: Anteil `fraction` (0–1) im Uhrzeigersinn ab 12 Uhr. */
function slicePath(fraction: number, radius: number): string {
  const clamped = Math.min(0.9999, Math.max(0, fraction));
  if (clamped <= 0) return "";
  const angle = clamped * 2 * Math.PI;
  const x = 100 + radius * Math.sin(angle);
  const y = 100 - radius * Math.cos(angle);
  return `M100 100 L100 ${100 - radius} A${radius} ${radius} 0 ${clamped > 0.5 ? 1 : 0} 1 ${x.toFixed(2)} ${y.toFixed(2)} Z`;
}

function notify(title: string, body: string) {
  try {
    if (typeof Notification !== "undefined" && Notification.permission === "granted" && document.visibilityState !== "visible") {
      new Notification(title, { body, icon: "/icons/icon-192.png", tag: "studypie-pomodoro" });
    }
  } catch {
    // Benachrichtigungen sind optional.
  }
}

const subscribeNoop = () => () => undefined;

export function Pomodoro(props: PomodoroProps) {
  // Der Timer liest localStorage – deshalb erst im Browser rendern (kein Hydration-Konflikt).
  const mounted = useSyncExternalStore(
    subscribeNoop,
    () => true,
    () => false,
  );
  if (!mounted) {
    return (
      <div className="flex min-h-[60dvh] items-center justify-center" role="status" aria-label="Timer wird geladen">
        <PieMascot mood="sleeping" size={96} />
      </div>
    );
  }
  return <PomodoroTimer {...props} />;
}

function PomodoroTimer({ workMinutes, breakMinutes, subjects }: PomodoroProps) {
  const workMs = workMinutes * 60_000;
  const breakMs = breakMinutes * 60_000;
  const [state, setState] = useState<TimerState>(() => loadState(workMs));
  const [now, setNow] = useState(() => Date.now());
  const completing = useRef(false);

  const totalMs = state.phase === "focus" ? workMs : breakMs;
  const remainingMs = state.status === "running" && state.endsAt ? Math.max(0, state.endsAt - now) : Math.min(state.remainingMs, totalMs);
  const fraction = totalMs > 0 ? remainingMs / totalMs : 0;
  const seconds = Math.ceil(remainingMs / 1000);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // ohne Speicher läuft der Timer nur bis zum Neuladen
    }
  }, [state]);

  useEffect(() => {
    if (state.status !== "running") return;
    const interval = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(interval);
  }, [state.status]);

  useEffect(() => {
    const label = state.phase === "focus" ? "Fokus" : "Pause";
    document.title = state.status === "idle" ? "Pomodoro · StudyPie" : `${formatDuration(seconds)} · ${label} · StudyPie`;
    return () => {
      document.title = "StudyPie";
    };
  }, [seconds, state.phase, state.status]);

  const completePhase = useCallback(
    async (skipped: boolean) => {
      if (completing.current) return;
      completing.current = true;
      try {
        if (state.phase === "focus") {
          const focusedMs = skipped ? workMs - remainingMs : workMs;
          setState((current) => ({ ...current, phase: "break", status: skipped ? "idle" : "running", endsAt: skipped ? null : Date.now() + breakMs, remainingMs: breakMs, rounds: current.rounds + (skipped ? 0 : 1) }));
          if (focusedMs >= 60_000) {
            try {
              const result = await postJson<ActivityResult>("/api/activity", {
                kind: "pomodoro",
                subjectId: state.subjectId || null,
                durationSeconds: Math.round(focusedMs / 1000),
              });
              if (!skipped) {
                toast.success("Fokuszeit geschafft – stark! 🍒", { description: `+${result.xpEarned} XP · Jetzt ${breakMinutes} Min. Pause.` });
                celebrate(result.leveledUp ? "confetti" : "hearts");
              }
            } catch {
              if (!skipped) toast.success("Fokuszeit geschafft – stark! 🍒");
            }
          }
          if (!skipped) notify("Fokuszeit geschafft! 🍒", `Zeit für ${breakMinutes} Minuten Pause.`);
        } else {
          setState((current) => ({ ...current, phase: "focus", status: "idle", endsAt: null, remainingMs: workMs }));
          if (!skipped) {
            toast("Pause vorbei – bereit für die nächste Runde?");
            notify("Pause vorbei", "Bereit für die nächste Fokusrunde? 💗");
          }
        }
      } finally {
        completing.current = false;
      }
    },
    [breakMinutes, breakMs, remainingMs, state.phase, state.subjectId, workMs],
  );

  useEffect(() => {
    if (state.status === "running" && state.endsAt !== null && now >= state.endsAt) void completePhase(false);
  }, [completePhase, now, state.endsAt, state.status]);

  const start = () => {
    // Beim ersten Start freundlich um Erlaubnis für den Hinweis am Ende fragen.
    if (typeof Notification !== "undefined" && Notification.permission === "default") void Notification.requestPermission().catch(() => undefined);
    const base = Date.now();
    setNow(base);
    setState((current) => ({ ...current, status: "running", endsAt: base + Math.min(current.remainingMs, totalMs) }));
  };
  const pause = () => setState((current) => ({ ...current, status: "paused", endsAt: null, remainingMs }));
  const reset = () => setState((current) => ({ ...current, status: "idle", endsAt: null, remainingMs: current.phase === "focus" ? workMs : breakMs }));

  const focus = state.phase === "focus";
  const mood = state.status === "running" ? (focus ? "thinking" : "sleeping") : state.rounds > 0 ? "proud" : "happy";

  return (
    <div className="mx-auto flex max-w-md flex-col items-center text-center">
      <div className="mb-4 inline-flex rounded-full bg-muted p-1" role="group" aria-label="Phase">
        {(["focus", "break"] as const).map((phase) => (
          <button
            key={phase}
            type="button"
            aria-pressed={state.phase === phase}
            onClick={() => setState((current) => ({ ...current, phase, status: "idle", endsAt: null, remainingMs: phase === "focus" ? workMs : breakMs }))}
            className={cn(
              "rounded-full px-5 py-1.5 font-heading text-sm font-bold transition-colors",
              state.phase === phase ? "bg-card text-foreground shadow-soft" : "text-muted-foreground",
            )}
          >
            {phase === "focus" ? "Fokus" : "Pause"}
          </button>
        ))}
      </div>

      {/* Der Kuchen: Die Füllung schrumpft mit der verbleibenden Zeit – Stück für Stück „aufgegessen“. */}
      <div className="relative">
        <svg viewBox="0 0 200 200" className="size-72 sm:size-80" role="img" aria-label={`${focus ? "Fokus" : "Pause"}: noch ${formatDuration(seconds)} Minuten`}>
          <ellipse cx="100" cy="190" rx="70" ry="6" fill="var(--foreground)" opacity="0.08" />
          <circle cx="100" cy="100" r="92" fill="#f5be6e" stroke="#d9954a" strokeWidth="3" />
          <circle cx="100" cy="100" r="80" fill="var(--pie-cream)" stroke="#e8a95b" strokeWidth="2" />
          <path d={slicePath(fraction, 78)} fill={focus ? "#e11d48" : "#f472b6"} />
          {fraction >= 0.9999 ? <circle cx="100" cy="100" r="78" fill={focus ? "#e11d48" : "#f472b6"} /> : null}
          {/* Teiggitter */}
          <g stroke="#f5be6e" strokeWidth="5" strokeLinecap="round" opacity="0.9">
            <path d="M52 52 L148 148 M148 52 L52 148 M100 24 L100 176 M24 100 L176 100" />
          </g>
          {/* Wellenrand */}
          <g fill="#f5be6e" stroke="#d9954a" strokeWidth="1.5">
            {Array.from({ length: 16 }, (_, index) => {
              const angle = (index / 16) * 2 * Math.PI;
              return <circle key={index} cx={(100 + 92 * Math.sin(angle)).toFixed(2)} cy={(100 - 92 * Math.cos(angle)).toFixed(2)} r="7" />;
            })}
          </g>
          <circle cx="100" cy="100" r="46" fill="var(--card)" stroke="#e8a95b" strokeWidth="2" />
        </svg>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="font-heading text-4xl font-bold tabular-nums" aria-hidden="true">
            {formatDuration(seconds)}
          </span>
          <span className="text-xs font-semibold text-muted-foreground">{focus ? "Fokus" : "Pause"}</span>
        </div>
      </div>

      <div className="mt-5 flex items-center gap-3">
        <Button variant="secondary" size="icon" aria-label="Zurücksetzen" onClick={reset} disabled={state.status === "idle" && remainingMs === totalMs}>
          <RotateCcw aria-hidden="true" />
        </Button>
        {state.status === "running" ? (
          <Button size="lg" onClick={pause} className="min-w-40">
            <Pause aria-hidden="true" />
            Pause
          </Button>
        ) : (
          <Button size="lg" onClick={start} className="min-w-40">
            <Play aria-hidden="true" />
            {state.status === "paused" ? "Weiter" : focus ? "Fokus starten" : "Pause starten"}
          </Button>
        )}
        <Button variant="secondary" size="icon" aria-label="Phase überspringen" onClick={() => void completePhase(true)}>
          <SkipForward aria-hidden="true" />
        </Button>
      </div>

      <div className="mt-5 flex items-center gap-3">
        <PieMascot mood={mood} size={64} animated={state.status === "running"} />
        <p className="text-left text-sm text-muted-foreground">
          {state.status === "running"
            ? focus
              ? "Handy weg, ein Thema, volle Aufmerksamkeit. Pie passt auf die Zeit auf."
              : "Kurz durchatmen, strecken, Wasser trinken. 💗"
            : state.rounds > 0
              ? `${state.rounds} ${state.rounds === 1 ? "Runde" : "Runden"} geschafft – stark!`
              : `${workMinutes} Minuten konzentriert lernen, dann ${breakMinutes} Minuten Pause.`}
        </p>
      </div>

      {subjects.length > 0 ? (
        <div className="mt-6 w-full max-w-xs text-left">
          <Label htmlFor="pomodoro-subject">Wofür lernst du gerade?</Label>
          <Select id="pomodoro-subject" value={state.subjectId} onChange={(event) => setState((current) => ({ ...current, subjectId: event.target.value }))}>
            <option value="">Kein bestimmtes Fach</option>
            {subjects.map((subject) => (
              <option key={subject.id} value={subject.id}>
                {subject.emoji} {subject.name}
              </option>
            ))}
          </Select>
        </div>
      ) : null}
    </div>
  );
}
