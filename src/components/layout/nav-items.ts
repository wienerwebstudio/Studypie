import { CalendarDays, GraduationCap, Home, Library, MessageCircleHeart, Settings, Timer, type LucideIcon } from "lucide-react";

export interface NavItem {
  href: string;
  label: string;
  shortLabel: string;
  icon: LucideIcon;
  /** Zusätzliche Pfad-Präfixe, bei denen der Eintrag aktiv ist. */
  match?: string[];
}

export const PRIMARY_NAV: NavItem[] = [
  { href: "/", label: "Heute", shortLabel: "Heute", icon: Home },
  { href: "/faecher", label: "Fächer", shortLabel: "Fächer", icon: Library },
  { href: "/lernen", label: "Lernen", shortLabel: "Lernen", icon: GraduationCap },
  { href: "/chat", label: "Pie fragen", shortLabel: "Pie", icon: MessageCircleHeart },
];

export const SECONDARY_NAV: NavItem[] = [
  { href: "/plan", label: "Lernplan", shortLabel: "Plan", icon: CalendarDays },
  { href: "/timer", label: "Pomodoro", shortLabel: "Timer", icon: Timer },
  { href: "/einstellungen", label: "Einstellungen", shortLabel: "Mehr", icon: Settings },
];

export function isActive(pathname: string, item: NavItem): boolean {
  if (item.href === "/") return pathname === "/";
  const prefixes = [item.href, ...(item.match ?? [])];
  return prefixes.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}
