"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition, type ReactNode } from "react";
import { BellRing, Monitor, Moon, Sun } from "lucide-react";
import { toast } from "sonner";
import { celebrate } from "@/components/celebration";
import { applyTheme } from "@/components/layout/theme";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { FieldHint, Input, Label, Select } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { updateSettingsAction, type SettingsInput } from "@/lib/actions/settings";
import { ApiError, postJson } from "@/lib/extract/browser";
import { currentSubscription, disablePush, enablePush, pushSupport, type PushSupport } from "@/lib/push-client";
import type { Profile, Theme } from "@/lib/types";
import { cn } from "@/lib/utils";

function useSave() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const save = (input: SettingsInput, options: { silent?: boolean; onDone?: () => void } = {}) => {
    startTransition(async () => {
      const result = await updateSettingsAction(input);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      if (!options.silent) toast.success("Gespeichert");
      options.onDone?.();
      router.refresh();
    });
  };
  return { save, pending };
}

export function SettingsSection({ title, description, children, id }: { title: string; description?: string; children: ReactNode; id?: string }) {
  return (
    <section id={id} className="scroll-mt-24 rounded-2xl border border-border bg-card p-5 shadow-soft sm:p-6">
      <h2 className="text-lg">{title}</h2>
      {description ? <p className="mt-0.5 text-sm text-muted-foreground">{description}</p> : null}
      <div className="mt-4 flex flex-col gap-4">{children}</div>
    </section>
  );
}

function Row({ label, hint, htmlFor, children }: { label: string; hint?: string; htmlFor?: string; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4">
      <div className="min-w-0">
        <Label htmlFor={htmlFor} className="mb-0">
          {label}
        </Label>
        {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  );
}

// ───────────────────────── Profil ─────────────────────────
export function ProfileForm({ displayName, email }: { displayName: string; email: string }) {
  const { save, pending } = useSave();
  const [name, setName] = useState(displayName);
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        save({ display_name: name });
      }}
      className="flex flex-col gap-4"
    >
      <div>
        <Label htmlFor="settings-name">Dein Name</Label>
        <div className="flex gap-2">
          <Input id="settings-name" value={name} maxLength={60} onChange={(event) => setName(event.target.value)} placeholder="Wie darf Pie dich nennen?" />
          <Button type="submit" variant="secondary" loading={pending} disabled={name.trim() === displayName.trim()}>
            Speichern
          </Button>
        </div>
      </div>
      <div>
        <Label htmlFor="settings-email">E-Mail</Label>
        <Input id="settings-email" value={email} readOnly disabled />
      </div>
    </form>
  );
}

// ───────────────────────── Darstellung ─────────────────────────
const THEMES: Array<{ value: Theme; label: string; icon: typeof Sun }> = [
  { value: "system", label: "System", icon: Monitor },
  { value: "light", label: "Hell", icon: Sun },
  { value: "dark", label: "Dunkel", icon: Moon },
];

export function AppearanceForm({ theme, celebrations }: { theme: Theme; celebrations: boolean }) {
  const { save } = useSave();
  const [current, setCurrent] = useState<Theme>(theme);
  const [party, setParty] = useState(celebrations);
  return (
    <>
      <fieldset>
        <legend className="mb-1.5 font-heading text-sm font-bold">Farbschema</legend>
        <div className="grid grid-cols-3 gap-2">
          {THEMES.map((item) => (
            <button
              key={item.value}
              type="button"
              aria-pressed={current === item.value}
              onClick={() => {
                setCurrent(item.value);
                applyTheme(item.value);
                save({ theme: item.value }, { silent: true });
              }}
              className={cn(
                "flex flex-col items-center gap-1 rounded-2xl border-2 px-2 py-3 font-heading text-sm font-bold transition-colors",
                current === item.value ? "border-primary bg-secondary text-secondary-foreground" : "border-border hover:border-input",
              )}
            >
              <item.icon className="size-5" aria-hidden="true" />
              {item.label}
            </button>
          ))}
        </div>
      </fieldset>
      <Row label="Herzen & Konfetti" hint="Kleine Feier-Animation bei Erfolgen" htmlFor="settings-celebrations">
        <Switch
          id="settings-celebrations"
          checked={party}
          onCheckedChange={(checked) => {
            setParty(checked);
            save({ celebrations: checked }, { silent: true, onDone: () => checked && setTimeout(() => celebrate("hearts"), 400) });
          }}
        />
      </Row>
    </>
  );
}

// ───────────────────────── Lernen ─────────────────────────
const COMMON_TIMEZONES = ["Europe/Vienna", "Europe/Berlin", "Europe/Zurich", "Europe/London", "Europe/Lisbon", "Europe/Athens", "America/New_York", "Asia/Tokyo"];

export function LearningForm({ profile }: { profile: Pick<Profile, "daily_goal_cards" | "pomodoro_work_minutes" | "pomodoro_break_minutes" | "timezone"> }) {
  const { save, pending } = useSave();
  const [goal, setGoal] = useState(String(profile.daily_goal_cards));
  const [work, setWork] = useState(String(profile.pomodoro_work_minutes));
  const [pause, setPause] = useState(String(profile.pomodoro_break_minutes));
  const [timezone, setTimezone] = useState(profile.timezone);
  const [detected, setDetected] = useState<string | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      try {
        setDetected(Intl.DateTimeFormat().resolvedOptions().timeZone);
      } catch {
        setDetected(null);
      }
    }, 0);
    return () => clearTimeout(timer);
  }, []);

  const zones = [...new Set([timezone, ...(detected ? [detected] : []), ...COMMON_TIMEZONES])];
  const dirty =
    goal !== String(profile.daily_goal_cards) ||
    work !== String(profile.pomodoro_work_minutes) ||
    pause !== String(profile.pomodoro_break_minutes) ||
    timezone !== profile.timezone;

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        save({
          daily_goal_cards: Number.parseInt(goal, 10),
          pomodoro_work_minutes: Number.parseInt(work, 10),
          pomodoro_break_minutes: Number.parseInt(pause, 10),
          timezone,
        });
      }}
      className="flex flex-col gap-4"
    >
      <div>
        <Label htmlFor="settings-goal">Neue Karten pro Tag</Label>
        <Input id="settings-goal" type="number" inputMode="numeric" min={1} max={500} value={goal} onChange={(event) => setGoal(event.target.value)} className="max-w-32" />
        <FieldHint>So viele neue Karten führt Pie täglich höchstens ein. Wiederholungen kommen immer dazu.</FieldHint>
      </div>
      <div className="grid max-w-sm grid-cols-2 gap-3">
        <div>
          <Label htmlFor="settings-work">Fokus (Min.)</Label>
          <Input id="settings-work" type="number" inputMode="numeric" min={5} max={120} value={work} onChange={(event) => setWork(event.target.value)} />
        </div>
        <div>
          <Label htmlFor="settings-break">Pause (Min.)</Label>
          <Input id="settings-break" type="number" inputMode="numeric" min={1} max={60} value={pause} onChange={(event) => setPause(event.target.value)} />
        </div>
      </div>
      <div className="max-w-sm">
        <Label htmlFor="settings-timezone">Zeitzone</Label>
        <Select id="settings-timezone" value={timezone} onChange={(event) => setTimezone(event.target.value)}>
          {zones.map((zone) => (
            <option key={zone} value={zone}>
              {zone.replace(/_/g, " ")}
              {zone === detected ? " (dieses Gerät)" : ""}
            </option>
          ))}
        </Select>
        <FieldHint>Bestimmt, wann für dich ein neuer Lerntag beginnt (Streak, Tagesziel, Erinnerungen).</FieldHint>
      </div>
      <Button type="submit" variant="secondary" loading={pending} disabled={!dirty} className="self-start">
        Speichern
      </Button>
    </form>
  );
}

// ───────────────────────── Erinnerungen ─────────────────────────
const SUPPORT_MESSAGES: Record<Exclude<PushSupport, "ok">, string> = {
  unsupported: "Dieser Browser unterstützt leider keine Push-Benachrichtigungen.",
  "not-configured": "Push ist auf dem Server noch nicht eingerichtet. Erzeuge VAPID-Schlüssel mit „npm run vapid“ (siehe README).",
  denied: "Benachrichtigungen sind für diese Seite blockiert. Erlaube sie in den Browser-Einstellungen, dann kannst du sie hier einschalten.",
  "ios-install": "Am iPhone: Füge StudyPie über „Teilen → Zum Home-Bildschirm“ hinzu. In der installierten App kannst du Erinnerungen einschalten.",
};

export function ReminderForm({ enabled, hour }: { enabled: boolean; hour: number }) {
  const router = useRouter();
  const { save } = useSave();
  const [support, setSupport] = useState<PushSupport | null>(null);
  const [active, setActive] = useState(false);
  const [busy, setBusy] = useState(false);
  const [reminderHour, setReminderHour] = useState(hour);

  useEffect(() => {
    let cancelled = false;
    const check = async () => {
      const value = pushSupport();
      const subscription = value === "ok" ? await currentSubscription().catch(() => null) : null;
      if (!cancelled) {
        setSupport(value);
        setActive(enabled && subscription !== null);
      }
    };
    void check();
    return () => {
      cancelled = true;
    };
  }, [enabled]);

  const toggle = async (checked: boolean) => {
    setBusy(true);
    try {
      if (checked) {
        await enablePush(reminderHour);
        setActive(true);
        toast.success("Erinnerungen sind an 💗", { description: `Pie meldet sich täglich um ${reminderHour}:00 Uhr – nur wenn du noch nicht gelernt hast.` });
      } else {
        await disablePush();
        setActive(false);
        toast.success("Erinnerungen sind aus");
      }
      setSupport(pushSupport());
      router.refresh();
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : "Das hat nicht geklappt. Versuch es bitte noch einmal.");
      setSupport(pushSupport());
    } finally {
      setBusy(false);
    }
  };

  const test = async () => {
    setBusy(true);
    try {
      await postJson("/api/push/test", {});
      toast.success("Test-Nachricht ist unterwegs 🍒");
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : "Die Test-Nachricht konnte nicht gesendet werden.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      {support && support !== "ok" ? <Alert variant="warning">{SUPPORT_MESSAGES[support]}</Alert> : null}
      <Row label="Tägliche Lern-Erinnerung" hint="Nur wenn du an dem Tag noch nicht gelernt hast" htmlFor="settings-reminders">
        <Switch id="settings-reminders" checked={active} disabled={busy || support === null || (support !== "ok" && !active)} onCheckedChange={(checked) => void toggle(checked)} />
      </Row>
      <Row label="Uhrzeit" htmlFor="settings-reminder-hour">
        <Select
          id="settings-reminder-hour"
          value={reminderHour}
          onChange={(event) => {
            const value = Number(event.target.value);
            setReminderHour(value);
            save({ reminder_hour: value }, { silent: true });
          }}
          className="w-28"
        >
          {Array.from({ length: 24 }, (_, value) => (
            <option key={value} value={value}>
              {String(value).padStart(2, "0")}:00
            </option>
          ))}
        </Select>
      </Row>
      {active ? (
        <Button variant="secondary" onClick={() => void test()} loading={busy} className="self-start">
          <BellRing aria-hidden="true" />
          Test-Nachricht senden
        </Button>
      ) : null}
    </>
  );
}
