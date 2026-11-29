import { getSettingsData } from "@/actions/settings";
import { Navbar } from "@/components/Navbar";
import { SettingsPageClient } from "@/components/settings/SettingsPageClient";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const data = await getSettingsData();

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <Navbar />

      <main className="flex-1 max-w-7xl w-full mx-auto p-4 sm:p-6 lg:p-8">
        <SettingsPageClient initialData={data} />
      </main>
    </div>
  );
}
