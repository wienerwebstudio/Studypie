import { cn } from "@/lib/utils";
import { PieMascot } from "@/components/mascot/pie-mascot";

interface LogoProps {
  className?: string;
  size?: "sm" | "md" | "lg";
  showMascot?: boolean;
}

const SIZES = {
  sm: { text: "text-xl", icon: 30 },
  md: { text: "text-2xl", icon: 38 },
  lg: { text: "text-4xl", icon: 56 },
} as const;

/** Schriftzug „StudyPie“ mit Maskottchen. */
export function Logo({ className, size = "md", showMascot = true }: LogoProps) {
  const s = SIZES[size];
  return (
    <span className={cn("inline-flex items-center gap-1.5 font-heading font-bold leading-none", s.text, className)}>
      {showMascot ? <PieMascot size={s.icon} className="-my-1" /> : null}
      <span aria-label="StudyPie">
        <span className="text-foreground">Study</span>
        <span className="text-primary dark:text-pie-pink">Pie</span>
      </span>
    </span>
  );
}
