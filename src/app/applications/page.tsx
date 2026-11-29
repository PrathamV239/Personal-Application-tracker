import { getApplicationsPage } from "@/actions/applications";
import { Navbar } from "@/components/Navbar";
import { ApplicationsPageClient } from "@/components/applications/ApplicationsPageClient";

export const dynamic = "force-dynamic";

export default async function ApplicationsPage() {
  const data = await getApplicationsPage({});

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <Navbar />

      <main className="flex-1 max-w-7xl w-full mx-auto p-4 sm:p-6 lg:p-8">
        <ApplicationsPageClient initialData={data} />
      </main>
    </div>
  );
}
