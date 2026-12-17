import { EmptyState, PageHeader } from "@/components/state";
import { requireProfile } from "@/lib/supabase/server";

export default async function DashboardPage() {
  const { profile } = await requireProfile();
  return (
    <>
      <PageHeader title={`Hallo ${profile.display_name ?? "du"}!`} description="Schön, dass du da bist." />
      <EmptyState title="Dein Dashboard entsteht gerade">Gleich geht es los. 💗</EmptyState>
    </>
  );
}
