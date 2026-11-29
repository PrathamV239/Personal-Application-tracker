import { getInsightsData } from "@/actions/insights";
import { Navbar } from "@/components/Navbar";
import { InsightsPageClient } from "@/components/insights/InsightsPageClient";

export const dynamic = "force-dynamic";

export default async function InsightsPage() {
  const data = await getInsightsData(30);

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <Navbar />

      <main className="flex-1 max-w-7xl w-full mx-auto p-4 sm:p-6 lg:p-8">
        <InsightsPageClient initialData={data} />
      </main>
    </div>
  );
}
