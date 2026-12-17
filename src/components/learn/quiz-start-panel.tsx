"use client";

import { useState, useTransition } from "react";
import { ClipboardCheck, HelpCircle, Play } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label, Select } from "@/components/ui/input";
import { startAttemptAction } from "@/lib/actions/quiz";
import { suggestedMinutes } from "@/lib/quiz";
import { truncate } from "@/lib/utils";

interface QuizStartPanelProps {
  subjectId: string;
  questionCount: number;
  weakCount: number;
  documents: Array<{ id: string; title: string; questions: number }>;
}

function counts(max: number, steps: number[]): number[] {
  const list = steps.filter((step) => step < max);
  if (max > 0) list.push(Math.min(max, 100));
  return [...new Set(list)];
}

export function QuizStartPanel({ subjectId, questionCount, weakCount, documents }: QuizStartPanelProps) {
  const [pending, startTransition] = useTransition();
  const [which, setWhich] = useState<"quiz" | "exam" | null>(null);
  const quizCounts = counts(questionCount, [5, 10, 15, 20, 30]);
  const examCounts = counts(questionCount, [10, 20, 30, 40, 60]);
  const [examCount, setExamCount] = useState<number>(examCounts.includes(20) ? 20 : (examCounts[examCounts.length - 1] ?? 0));
  const [minutes, setMinutes] = useState<number>(suggestedMinutes(examCounts.includes(20) ? 20 : (examCounts[examCounts.length - 1] ?? 0)));

  const start = (mode: "quiz" | "exam", formData: FormData) => {
    formData.set("mode", mode);
    setWhich(mode);
    startTransition(async () => {
      const result = await startAttemptAction(subjectId, formData);
      if (result && !result.ok) toast.error(result.error);
    });
  };

  const disabled = questionCount === 0;

  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <HelpCircle className="size-5 text-primary dark:text-pie-pink" aria-hidden="true" />
            Quiz
          </CardTitle>
          <CardDescription>Frage für Frage mit sofortigem Feedback und Erklärung.</CardDescription>
        </CardHeader>
        <CardContent>
          <form action={(formData) => start("quiz", formData)} className="flex flex-col gap-3">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label htmlFor="quiz-count">Fragen</Label>
                <Select id="quiz-count" name="count" defaultValue={quizCounts.includes(10) ? 10 : quizCounts[quizCounts.length - 1]} disabled={disabled}>
                  {quizCounts.map((count) => (
                    <option key={count} value={count}>
                      {count === questionCount ? `Alle ${count}` : count}
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <Label htmlFor="quiz-strategy">Auswahl</Label>
                <Select id="quiz-strategy" name="strategy" defaultValue="smart" disabled={disabled}>
                  <option value="smart">Klug gemischt</option>
                  <option value="weak" disabled={weakCount === 0}>
                    Nur meine Fehler{weakCount > 0 ? ` (${weakCount})` : ""}
                  </option>
                  <option value="random">Zufällig</option>
                </Select>
              </div>
            </div>
            {documents.length > 1 ? (
              <div>
                <Label htmlFor="quiz-document">Unterlage</Label>
                <Select id="quiz-document" name="documentId" defaultValue="" disabled={disabled}>
                  <option value="">Alle Unterlagen</option>
                  {documents.map((doc) => (
                    <option key={doc.id} value={doc.id}>
                      {truncate(doc.title, 40)} ({doc.questions})
                    </option>
                  ))}
                </Select>
              </div>
            ) : null}
            <Button type="submit" size="lg" disabled={disabled} loading={pending && which === "quiz"}>
              <Play aria-hidden="true" />
              Quiz starten
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card id="klausur" className="scroll-mt-24">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ClipboardCheck className="size-5 text-primary dark:text-pie-pink" aria-hidden="true" />
            Probeklausur
          </CardTitle>
          <CardDescription>Unter Prüfungsbedingungen: mit Zeitlimit, Auswertung erst am Ende.</CardDescription>
        </CardHeader>
        <CardContent>
          <form action={(formData) => start("exam", formData)} className="flex flex-col gap-3">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label htmlFor="exam-count">Fragen</Label>
                <Select
                  id="exam-count"
                  name="count"
                  value={examCount}
                  disabled={disabled}
                  onChange={(event) => {
                    const value = Number(event.target.value);
                    setExamCount(value);
                    setMinutes(suggestedMinutes(value));
                  }}
                >
                  {examCounts.map((count) => (
                    <option key={count} value={count}>
                      {count === questionCount ? `Alle ${count}` : count}
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <Label htmlFor="exam-minutes">Zeit (Minuten)</Label>
                <Select id="exam-minutes" name="minutes" value={minutes} disabled={disabled} onChange={(event) => setMinutes(Number(event.target.value))}>
                  {[...new Set([5, 10, 15, 20, 30, 45, 60, 90, 120, minutes])]
                    .sort((a, b) => a - b)
                    .map((value) => (
                      <option key={value} value={value}>
                        {value}
                      </option>
                    ))}
                </Select>
              </div>
            </div>
            <p className="text-xs text-muted-foreground">Empfehlung: etwa 90 Sekunden pro Frage. Die Fragen werden zufällig aus dem ganzen Fach gezogen.</p>
            <Button type="submit" size="lg" variant="secondary" disabled={disabled} loading={pending && which === "exam"}>
              <ClipboardCheck aria-hidden="true" />
              Klausur starten
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
