"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Download, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { FieldHint, Input, Label, Select } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { deleteAccountAction } from "@/lib/actions/account";
import { updateSettingsAction } from "@/lib/actions/settings";
import { FEATURE_LABELS } from "@/lib/ai/models";
import { formatTokens, formatUsd } from "@/lib/ai/pricing";
import type { UsageRow } from "@/lib/types";

const DELETE_WORD = "LÖSCHEN";
const LIMIT_PRESETS = [1_000_000, 2_500_000, 5_000_000, 10_000_000, 25_000_000, 50_000_000];

interface UsagePanelProps {
  rows: UsageRow[];
  totalTokens: number;
  totalCostUsd: number;
  requests: number;
  limit: number;
  monthLabel: string;
}

export function UsagePanel({ rows, totalTokens, totalCostUsd, requests, limit, monthLabel }: UsagePanelProps) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [value, setValue] = useState(limit);
  const ratio = limit > 0 ? totalTokens / limit : 1;
  const reached = totalTokens >= limit;

  // nach Funktion zusammenfassen (ein Modell pro Funktion ist der Normalfall)
  const byFeature = new Map<string, { tokens: number; cost: number; requests: number }>();
  for (const row of rows) {
    const entry = byFeature.get(row.feature) ?? { tokens: 0, cost: 0, requests: 0 };
    entry.tokens += row.total_tokens;
    entry.cost += row.cost_usd;
    entry.requests += row.requests;
    byFeature.set(row.feature, entry);
  }
  const features = [...byFeature.entries()].sort((a, b) => b[1].tokens - a[1].tokens);
  const options = [...new Set([...LIMIT_PRESETS, limit])].sort((a, b) => a - b);

  const save = (next: number) => {
    setValue(next);
    startTransition(async () => {
      const result = await updateSettingsAction({ monthly_token_limit: next });
      if (!result.ok) {
        toast.error(result.error);
        setValue(limit);
        return;
      }
      toast.success("Monatslimit gespeichert");
      router.refresh();
    });
  };

  return (
    <>
      <div>
        <div className="flex items-baseline justify-between gap-2">
          <p className="font-heading text-2xl font-bold">
            {formatTokens(totalTokens)} <span className="text-base font-semibold text-muted-foreground">/ {formatTokens(limit)} Tokens</span>
          </p>
          <p className="text-sm font-semibold text-muted-foreground">≈ {formatUsd(totalCostUsd)}</p>
        </div>
        <Progress
          value={Math.min(1, ratio)}
          max={1}
          label="Verbrauch im Verhältnis zum Monatslimit"
          className="mt-2 h-3"
          color={reached ? "var(--destructive)" : ratio > 0.8 ? "#f59e0b" : undefined}
        />
        <p className="mt-1.5 text-xs text-muted-foreground">
          {monthLabel} · {requests} {requests === 1 ? "Anfrage" : "Anfragen"} · Kosten geschätzt nach Listenpreis in US-Dollar
        </p>
      </div>

      {reached ? (
        <Alert variant="warning">
          Das Monatslimit ist erreicht. Pie pausiert KI-Funktionen bis zum Monatswechsel – Karten lernen und Quiz funktionieren weiter. Du kannst das
          Limit unten erhöhen.
        </Alert>
      ) : null}

      {features.length > 0 ? (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <caption className="sr-only">Verbrauch nach Funktion</caption>
            <thead>
              <tr className="border-b border-border text-left text-xs text-muted-foreground">
                <th scope="col" className="py-1.5 pr-2 font-semibold">
                  Funktion
                </th>
                <th scope="col" className="px-2 py-1.5 text-right font-semibold">
                  Anfragen
                </th>
                <th scope="col" className="px-2 py-1.5 text-right font-semibold">
                  Tokens
                </th>
                <th scope="col" className="py-1.5 pl-2 text-right font-semibold">
                  Kosten
                </th>
              </tr>
            </thead>
            <tbody>
              {features.map(([feature, entry]) => (
                <tr key={feature} className="border-b border-border/60 last:border-0">
                  <th scope="row" className="py-1.5 pr-2 text-left font-medium">
                    {FEATURE_LABELS[feature] ?? feature}
                  </th>
                  <td className="px-2 py-1.5 text-right tabular-nums">{entry.requests}</td>
                  <td className="px-2 py-1.5 text-right tabular-nums">{formatTokens(entry.tokens)}</td>
                  <td className="py-1.5 pl-2 text-right tabular-nums">{formatUsd(entry.cost)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">In diesem Monat gab es noch keine KI-Anfragen.</p>
      )}

      <div className="max-w-xs">
        <Label htmlFor="settings-limit">Monatslimit</Label>
        <Select id="settings-limit" value={value} disabled={pending} onChange={(event) => save(Number(event.target.value))}>
          {options.map((option) => (
            <option key={option} value={option}>
              {formatTokens(option)} Tokens
            </option>
          ))}
        </Select>
        <FieldHint>Ist das Limit erreicht, stellt Pie keine KI-Anfragen mehr – so gibt es keine Überraschung auf der Rechnung.</FieldHint>
      </div>
    </>
  );
}

export function AccountPanel({ canDelete }: { canDelete: boolean }) {
  const [open, setOpen] = useState(false);
  const [confirmation, setConfirmation] = useState("");
  const [pending, startTransition] = useTransition();
  const matches = confirmation.trim().toUpperCase() === DELETE_WORD;

  const remove = () => {
    startTransition(async () => {
      const result = await deleteAccountAction(confirmation);
      if (result && !result.ok) toast.error(result.error);
    });
  };

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="font-heading text-sm font-bold">Meine Daten herunterladen</p>
          <p className="text-xs text-muted-foreground">Alle Fächer, Karten, Quizfragen, Chats und Statistiken als JSON-Datei.</p>
        </div>
        <Button asChild variant="secondary">
          <a href="/api/export" download>
            <Download aria-hidden="true" />
            Export
          </a>
        </Button>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-dashed border-border pt-4">
        <div className="min-w-0">
          <p className="font-heading text-sm font-bold text-destructive">Konto löschen</p>
          <p className="text-xs text-muted-foreground">Entfernt dein Konto, alle Inhalte, Dateien und Such-Vektoren. Das lässt sich nicht rückgängig machen.</p>
        </div>
        <Dialog
          open={open}
          onOpenChange={(next) => {
            setOpen(next);
            if (!next) setConfirmation("");
          }}
        >
          <DialogTrigger asChild>
            <Button variant="destructive">
              <Trash2 aria-hidden="true" />
              Konto löschen
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Konto wirklich löschen?</DialogTitle>
              <DialogDescription>
                Damit werden dein Konto und <strong>alle</strong> Daten endgültig gelöscht: Fächer, hochgeladene Dateien, Abschnitte und Embeddings,
                Zusammenfassungen, Karteikarten mit Lernfortschritt, Quizfragen, Chats, Lernplan und Statistiken.
              </DialogDescription>
            </DialogHeader>
            {!canDelete ? (
              <Alert variant="warning">Der Server ist noch nicht vollständig eingerichtet (SUPABASE_SERVICE_ROLE_KEY fehlt). Das Löschen ist deshalb gerade nicht möglich.</Alert>
            ) : null}
            <div className="mt-2">
              <Label htmlFor="delete-confirm">Tippe zur Bestätigung {DELETE_WORD}</Label>
              <Input
                id="delete-confirm"
                value={confirmation}
                onChange={(event) => setConfirmation(event.target.value)}
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                placeholder={DELETE_WORD}
              />
            </div>
            <DialogFooter>
              <Button variant="secondary" onClick={() => setOpen(false)} disabled={pending}>
                Abbrechen
              </Button>
              <Button variant="destructive" onClick={remove} loading={pending} disabled={!matches || !canDelete}>
                Endgültig löschen
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    </>
  );
}
