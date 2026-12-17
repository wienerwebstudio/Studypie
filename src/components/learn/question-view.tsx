"use client";

import { Check, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import type { GivenAnswer, QuizQuestion } from "@/lib/types";
import { cn } from "@/lib/utils";

interface QuestionViewProps {
  question: QuizQuestion;
  value: GivenAnswer;
  onChange: (value: GivenAnswer) => void;
  /** Lösung anzeigen (nach dem Prüfen bzw. in der Auswertung). */
  reveal?: boolean;
  disabled?: boolean;
  onSubmit?: () => void;
  autoFocus?: boolean;
}

function optionClasses(state: "idle" | "selected" | "correct" | "wrong" | "dim"): string {
  return cn(
    "flex w-full items-center gap-3 rounded-2xl border-2 px-4 py-3 text-left text-[0.95rem] font-medium transition-colors",
    state === "idle" && "border-border bg-card hover:border-input",
    state === "selected" && "border-primary bg-secondary text-secondary-foreground",
    state === "correct" && "border-success bg-success-soft text-success",
    state === "wrong" && "border-destructive bg-danger-soft text-destructive",
    state === "dim" && "border-border bg-card opacity-60",
  );
}

/** Stellt eine Quizfrage dar – für Quiz, Probeklausur und Auswertung. */
export function QuestionView({ question, value, onChange, reveal = false, disabled = false, onSubmit, autoFocus = false }: QuestionViewProps) {
  const locked = disabled || reveal;

  if (question.question_type === "multiple_choice") {
    return (
      <div role="radiogroup" aria-label="Antwortmöglichkeiten" className="flex flex-col gap-2">
        {question.options.map((option, index) => {
          const selected = value === index;
          const isCorrect = index === question.correct_index;
          const state = reveal ? (isCorrect ? "correct" : selected ? "wrong" : "dim") : selected ? "selected" : "idle";
          return (
            <button
              key={index}
              type="button"
              role="radio"
              aria-checked={selected}
              disabled={locked}
              onClick={() => onChange(index)}
              className={optionClasses(state)}
            >
              <span
                className={cn(
                  "grid size-7 shrink-0 place-items-center rounded-full border-2 font-heading text-sm font-bold",
                  state === "correct" ? "border-success bg-success text-white dark:text-[#14432a]" : state === "wrong" ? "border-destructive" : selected ? "border-primary bg-primary text-primary-foreground" : "border-input",
                )}
                aria-hidden="true"
              >
                {reveal && isCorrect ? <Check className="size-4" /> : reveal && selected ? <X className="size-4" /> : String.fromCharCode(65 + index)}
              </span>
              <span className="flex-1">{option}</span>
            </button>
          );
        })}
      </div>
    );
  }

  if (question.question_type === "true_false") {
    return (
      <div role="radiogroup" aria-label="Richtig oder falsch" className="grid grid-cols-2 gap-2">
        {[true, false].map((option) => {
          const selected = value === option;
          const isCorrect = option === question.correct_bool;
          const state = reveal ? (isCorrect ? "correct" : selected ? "wrong" : "dim") : selected ? "selected" : "idle";
          return (
            <button
              key={String(option)}
              type="button"
              role="radio"
              aria-checked={selected}
              disabled={locked}
              onClick={() => onChange(option)}
              className={cn(optionClasses(state), "justify-center py-4 font-heading text-base font-bold")}
            >
              {option ? "Richtig" : "Falsch"}
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <div>
      <label htmlFor={`cloze-${question.id}`} className="mb-1.5 block font-heading text-sm font-bold">
        Was gehört in die Lücke?
      </label>
      <Input
        id={`cloze-${question.id}`}
        value={typeof value === "string" ? value : ""}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter" && !event.nativeEvent.isComposing) {
            event.preventDefault();
            onSubmit?.();
          }
        }}
        disabled={locked}
        maxLength={300}
        autoComplete="off"
        autoCapitalize="none"
        spellCheck={false}
        autoFocus={autoFocus}
        placeholder="Deine Antwort"
        className="h-12 text-base"
      />
      {reveal ? (
        <p className="mt-2 text-sm">
          <span className="font-semibold text-success">Lösung:</span> {question.correct_text}
        </p>
      ) : null}
    </div>
  );
}

/** Fragetext; bei Lückentext wird die Lücke hervorgehoben. */
export function QuestionText({ question, className }: { question: QuizQuestion; className?: string }) {
  if (question.question_type !== "cloze") {
    return <p className={cn("whitespace-pre-wrap font-heading text-lg font-bold leading-snug sm:text-xl", className)}>{question.question}</p>;
  }
  const parts = question.question.split(/_{3,}/);
  return (
    <p className={cn("whitespace-pre-wrap font-heading text-lg font-bold leading-relaxed sm:text-xl", className)}>
      {parts.map((part, index) => (
        <span key={index}>
          {part}
          {index < parts.length - 1 ? (
            <span className="mx-1 inline-block min-w-16 rounded-lg border-b-4 border-accent bg-secondary px-2 text-center text-secondary-foreground" aria-label="Lücke">
              &nbsp;?&nbsp;
            </span>
          ) : null}
        </span>
      ))}
    </p>
  );
}
