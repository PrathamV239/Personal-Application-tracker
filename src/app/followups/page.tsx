import { getFollowupsPageData } from "@/actions/followups";
import { Navbar } from "@/components/Navbar";
import { FollowupsPageClient } from "@/components/followups/FollowupsPageClient";

export const dynamic = "force-dynamic";

export default async function FollowupsPage() {
  const data = await getFollowupsPageData();

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <Navbar openDueBadge={data.openItems.length} />

      <main className="flex-1 max-w-7xl w-full mx-auto p-4 sm:p-6 lg:p-8">
        <FollowupsPageClient initialData={data} />
      </main>
    </div>
  );
}

