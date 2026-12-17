"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import { Flame, LogOut, Menu, Sparkles } from "lucide-react";
import { signOutAction } from "@/app/(auth)/actions";
import { Celebration } from "@/components/celebration";
import { isActive, PRIMARY_NAV, SECONDARY_NAV, type NavItem } from "@/components/layout/nav-items";
import { ThemeSync } from "@/components/layout/theme-sync";
import { Logo } from "@/components/mascot/logo";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Progress } from "@/components/ui/progress";
import { levelProgress } from "@/lib/gamification";
import type { Theme } from "@/lib/types";
import { cn } from "@/lib/utils";

export interface ShellProfile {
  displayName: string;
  xp: number;
  streak: number;
  studiedToday: boolean;
  theme: Theme;
  celebrations: boolean;
}

function SidebarLink({ item, pathname }: { item: NavItem; pathname: string }) {
  const active = isActive(pathname, item);
  const Icon = item.icon;
  return (
    <Link
      href={item.href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "flex items-center gap-3 rounded-2xl px-3.5 py-2.5 font-heading text-[0.95rem] font-bold transition-colors",
        active ? "bg-primary text-primary-foreground shadow-soft" : "text-foreground hover:bg-muted",
      )}
    >
      <Icon className="size-5 shrink-0" aria-hidden="true" />
      {item.label}
    </Link>
  );
}

function StreakChip({ streak, studiedToday }: { streak: number; studiedToday: boolean }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-heading text-sm font-bold",
        studiedToday ? "bg-primary text-primary-foreground" : "bg-secondary text-secondary-foreground",
      )}
      title={studiedToday ? "Heute schon gelernt – stark!" : "Lern heute, um deinen Streak zu halten"}
    >
      <Flame className="size-4" aria-hidden="true" />
      <span aria-label={`${streak} Tage Streak`}>{streak}</span>
    </span>
  );
}

export function AppShell({ profile, children }: { profile: ShellProfile; children: ReactNode }) {
  const pathname = usePathname();
  const [moreOpen, setMoreOpen] = useState(false);
  const level = levelProgress(profile.xp);
  const moreActive = SECONDARY_NAV.some((item) => isActive(pathname, item));
  // Im Lern-/Chat-Modus soll nichts ablenken: dort blenden wir die Bottom-Nav auf dem Handy aus.
  const immersive = /\/(lernen|quiz\/spielen|klausur\/schreiben|chat)(\/|$)/.test(pathname) && pathname !== "/chat" && pathname !== "/lernen";

  return (
    <div className="min-h-dvh lg:pl-64">
      <ThemeSync theme={profile.theme} />
      <Celebration enabled={profile.celebrations} />
      <a
        href="#inhalt"
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[60] focus:rounded-xl focus:bg-card focus:px-4 focus:py-2 focus:shadow-lift"
      >
        Zum Inhalt springen
      </a>

      {/* ───── Sidebar (Desktop) ───── */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-border bg-card px-4 py-5 lg:flex">
        <Link href="/" className="mb-6 px-2">
          <Logo />
        </Link>
        <nav aria-label="Hauptnavigation" className="flex flex-1 flex-col gap-1">
          {PRIMARY_NAV.map((item) => (
            <SidebarLink key={item.href} item={item} pathname={pathname} />
          ))}
          <div className="my-3 border-t border-dashed border-border" />
          {SECONDARY_NAV.map((item) => (
            <SidebarLink key={item.href} item={item} pathname={pathname} />
          ))}
        </nav>
        <div className="rounded-2xl bg-muted p-3.5">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="truncate font-heading text-sm font-bold">{profile.displayName}</p>
              <p className="flex items-center gap-1 text-xs text-muted-foreground">
                <Sparkles className="size-3.5" aria-hidden="true" />
                Level {level.level} · {level.title}
              </p>
            </div>
            <StreakChip streak={profile.streak} studiedToday={profile.studiedToday} />
          </div>
          <Progress value={level.xpIntoLevel} max={level.xpForNext} label="Fortschritt zum nächsten Level" className="mt-2.5 h-2" />
          <p className="mt-1 text-[0.7rem] text-muted-foreground">
            {level.xpIntoLevel} / {level.xpForNext} XP bis Level {level.level + 1}
          </p>
        </div>
        <form action={signOutAction} className="mt-2">
          <button
            type="submit"
            className="flex w-full items-center gap-3 rounded-2xl px-3.5 py-2 text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <LogOut className="size-4" aria-hidden="true" />
            Abmelden
          </button>
        </form>
      </aside>

      {/* ───── Kopfzeile (Handy) ───── */}
      <header className={cn("sticky top-0 z-30 border-b border-border/70 bg-background/90 backdrop-blur-md lg:hidden", immersive && "hidden")}>
        <div className="pt-safe">
          <div className="flex h-14 items-center justify-between px-4">
            <Link href="/">
              <Logo size="sm" />
            </Link>
            <div className="flex items-center gap-2">
              <span className="rounded-full bg-muted px-2.5 py-1 font-heading text-xs font-bold text-muted-foreground">
                Lvl {level.level}
              </span>
              <StreakChip streak={profile.streak} studiedToday={profile.studiedToday} />
            </div>
          </div>
        </div>
      </header>

      <main
        id="inhalt"
        className={cn(
          "mx-auto w-full max-w-5xl px-4 pt-5 lg:px-8 lg:pb-10 lg:pt-8",
          immersive ? "pb-6" : "bottom-nav-offset",
        )}
      >
        {children}
      </main>

      {/* ───── Bottom-Navigation (Handy) ───── */}
      <nav
        aria-label="Hauptnavigation"
        className={cn(
          "fixed inset-x-0 bottom-0 z-40 border-t border-border bg-card/95 backdrop-blur-md lg:hidden",
          immersive && "hidden",
        )}
      >
        <ul className="pb-safe mx-auto grid max-w-lg grid-cols-5">
          {PRIMARY_NAV.map((item) => {
            const active = isActive(pathname, item);
            const Icon = item.icon;
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className="flex h-[4.25rem] flex-col items-center justify-center gap-0.5"
                >
                  <span
                    className={cn(
                      "grid h-8 w-14 place-items-center rounded-full transition-colors",
                      active ? "bg-primary text-primary-foreground" : "text-muted-foreground",
                    )}
                  >
                    <Icon className="size-[1.35rem]" aria-hidden="true" />
                  </span>
                  <span className={cn("font-heading text-[0.7rem] font-bold", active ? "text-foreground" : "text-muted-foreground")}>
                    {item.shortLabel}
                  </span>
                </Link>
              </li>
            );
          })}
          <li>
            <button
              type="button"
              onClick={() => setMoreOpen(true)}
              aria-haspopup="dialog"
              className="flex h-[4.25rem] w-full flex-col items-center justify-center gap-0.5"
            >
              <span
                className={cn(
                  "grid h-8 w-14 place-items-center rounded-full transition-colors",
                  moreActive ? "bg-primary text-primary-foreground" : "text-muted-foreground",
                )}
              >
                <Menu className="size-[1.35rem]" aria-hidden="true" />
              </span>
              <span className={cn("font-heading text-[0.7rem] font-bold", moreActive ? "text-foreground" : "text-muted-foreground")}>
                Mehr
              </span>
            </button>
          </li>
        </ul>
      </nav>

      <Dialog open={moreOpen} onOpenChange={setMoreOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Mehr</DialogTitle>
            <DialogDescription>
              {profile.displayName} · Level {level.level} ({level.title})
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-1">
            {SECONDARY_NAV.map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMoreOpen(false)}
                  className="flex items-center gap-3 rounded-2xl px-3 py-3 font-heading font-bold hover:bg-muted"
                >
                  <span className="grid size-10 place-items-center rounded-xl bg-secondary text-secondary-foreground">
                    <Icon className="size-5" aria-hidden="true" />
                  </span>
                  {item.label}
                </Link>
              );
            })}
            <form action={signOutAction}>
              <button
                type="submit"
                className="flex w-full items-center gap-3 rounded-2xl px-3 py-3 font-heading font-bold text-muted-foreground hover:bg-muted"
              >
                <span className="grid size-10 place-items-center rounded-xl bg-muted">
                  <LogOut className="size-5" aria-hidden="true" />
                </span>
                Abmelden
              </button>
            </form>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
