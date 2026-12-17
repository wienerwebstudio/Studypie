"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

const TABS = [
  { segment: "", label: "Übersicht" },
  { segment: "/unterlagen", label: "Unterlagen" },
  { segment: "/karten", label: "Karten" },
  { segment: "/quiz", label: "Quiz" },
  { segment: "/plan", label: "Lernplan" },
] as const;

export function SubjectTabs({ subjectId }: { subjectId: string }) {
  const pathname = usePathname();
  const base = `/faecher/${subjectId}`;
  return (
    <nav aria-label="Bereiche des Fachs" className="scrollbar-none -mx-4 mb-5 flex gap-1 overflow-x-auto px-4 lg:mx-0 lg:px-0">
      {TABS.map((tab) => {
        const href = `${base}${tab.segment}`;
        const active = tab.segment === "" ? pathname === base : pathname === href || pathname.startsWith(`${href}/`);
        return (
          <Link
            key={tab.segment}
            href={href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "whitespace-nowrap rounded-full px-4 py-2 font-heading text-sm font-bold transition-colors",
              active ? "bg-foreground text-background" : "bg-muted text-muted-foreground hover:bg-secondary hover:text-foreground",
            )}
          >
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}
