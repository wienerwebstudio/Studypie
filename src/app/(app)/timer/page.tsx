import type { Metadata } from "next";
import { PageHeader } from "@/components/state";
import { Pomodoro } from "@/components/timer/pomodoro";
import { getSubjects } from "@/lib/data";
import { requireProfile } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Pomodoro" };

export default async function TimerPage() {
  const [{ profile }, subjects] = await Promise.all([requireProfile(), getSubjects()]);
  return (
    <>
      <PageHeader title="Pomodoro" description="Konzentriert lernen in kleinen Stücken – wie ein Kuchen, den du Stück für Stück isst." />
      <Pomodoro
        workMinutes={profile.pomodoro_work_minutes}
        breakMinutes={profile.pomodoro_break_minutes}
        subjects={subjects.map((subject) => ({ id: subject.id, name: subject.name, emoji: subject.emoji }))}
      />
    </>
  );
}
