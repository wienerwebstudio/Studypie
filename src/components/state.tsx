import type { ReactNode } from "react";
import { PieMascot, type PieMood } from "@/components/mascot/pie-mascot";
import { cn } from "@/lib/utils";

interface StateProps {
  mood?: PieMood;
  title: string;
  children?: ReactNode;
  action?: ReactNode;
  className?: string;
  size?: number;
}

/** Leerer Zustand / Hinweis mit Maskottchen. */
export function EmptyState({ mood = "happy", title, children, action, className, size = 112 }: StateProps) {
  return (
    <div
      className={cn(
        "flex flex-col items-center rounded-3xl border-2 border-dashed border-border bg-card/60 px-6 py-9 text-center",
        className,
      )}
    >
      <PieMascot mood={mood} size={size} animated />
      <h2 className="mt-2 text-xl">{title}</h2>
      {children ? <div className="mt-1.5 max-w-md text-sm leading-relaxed text-muted-foreground">{children}</div> : null}
      {action ? <div className="mt-5 flex flex-wrap items-center justify-center gap-2">{action}</div> : null}
    </div>
  );
}

/** Fehlerzustand mit traurigem Pie. */
export function ErrorState({ title = "Ups, da ist etwas schiefgegangen", children, action, className }: Partial<StateProps>) {
  return (
    <EmptyState mood="sad" title={title} action={action} className={cn("border-solid border-danger-soft", className)}>
      {children ?? "Das lag nicht an dir. Versuch es bitte gleich noch einmal."}
    </EmptyState>
  );
}

export function PageHeader({
  title,
  description,
  actions,
  eyebrow,
}: {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  eyebrow?: ReactNode;
}) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        {eyebrow ? <div className="mb-1 text-sm font-medium text-muted-foreground">{eyebrow}</div> : null}
        <h1 className="text-2xl leading-tight sm:text-3xl">{title}</h1>
        {description ? <p className="mt-1 text-sm text-muted-foreground sm:text-base">{description}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}

export function LoadingPie({ label = "Pie holt deine Sachen …" }: { label?: string }) {
  return (
    <div role="status" className="flex flex-col items-center justify-center gap-2 py-16 text-center">
      <PieMascot mood="thinking" size={96} animated />
      <p className="font-heading font-bold text-muted-foreground">{label}</p>
    </div>
  );
}
