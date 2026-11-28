  import { getMainPageData } from "@/actions/main-page";
  import { Navbar } from "@/components/Navbar";
  import { MainPageClient } from "@/components/MainPageClient";
  import { Database, AlertTriangle } from "lucide-react";

  export const dynamic = "force-dynamic";

  export default async function TodayPage() {
    let mainPageData = null;
    let dbError = null;

    try {
      mainPageData = await getMainPageData();
    } catch (err: unknown) {
      console.error("Error loading main page data:", err);
      dbError = err instanceof Error ? err.message : String(err);
    }

    return (
    <div className="min-h-screen bg-background flex flex-col">
      <Navbar />

      <main className="flex-1 max-w-7xl w-full mx-auto p-4 sm:p-6 lg:p-8">
        {dbError ? (
          <div className="rounded-2xl border border-destructive/30 bg-destructive/10 p-6 sm:p-8 text-center max-w-2xl mx-auto mt-12">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-destructive/20 text-destructive mb-4">
              <AlertTriangle className="h-6 w-6" />
            </div>
            <h2 className="text-xl font-bold tracking-tight text-foreground">
              Database Connection Required
            </h2>
            <p className="mt-2 text-sm text-muted-foreground leading-relaxed">
              Could not connect to or fetch data from Neon Postgres. Please make sure{" "}
              <code className="text-foreground font-mono bg-secondary px-1.5 py-0.5 rounded">.env.local</code>{" "}
              contains your valid <code className="text-foreground font-mono bg-secondary px-1.5 py-0.5 rounded">DATABASE_URL</code>, and that you have run the database migrations and seed script.
            </p>

            <div className="mt-6 rounded-lg bg-card p-4 text-left border border-border">
              <div className="flex items-center gap-2 text-xs font-semibold text-muted-foreground mb-2">
                <Database className="h-4 w-4 text-primary" />
                <span>Run these commands in terminal:</span>
              </div>
              <pre className="text-xs font-mono bg-background p-3 rounded-md text-primary overflow-x-auto">
                {`npm run db:migrate\nnpm run db:seed`}
              </pre>
            </div>
          </div>
        ) : mainPageData ? (
          <MainPageClient initialData={mainPageData} />
        ) : null}
      </main>
    </div>
    );
  }
