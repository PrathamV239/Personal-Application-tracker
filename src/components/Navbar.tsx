"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Briefcase,
  CalendarDays,
  CalendarCheck,
  ListFilter,
  BarChart3,
  Settings,
  LogOut,
  Bell,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { getOpenFollowupCount } from "@/actions/nav";

export function Navbar({ openDueBadge }: { openDueBadge?: number }) {
  const pathname = usePathname();
  const router = useRouter();
  const [badgeCount, setBadgeCount] = useState<number>(openDueBadge ?? 0);

  useEffect(() => {
    if (openDueBadge !== undefined) {
      setBadgeCount(openDueBadge);
      return;
    }
    // Fetch count if not provided
    getOpenFollowupCount().then(setBadgeCount).catch(() => {});
  }, [openDueBadge, pathname]);

  async function handleLogout() {
    try {
      await fetch("/api/logout", { method: "POST" });
      router.push("/login");
      router.refresh();
    } catch (e) {
      console.error("Logout error:", e);
    }
  }

  const navLinks = [
    { href: "/", label: "Today", icon: CalendarDays },
    {
      href: "/followups",
      label: "Follow-ups",
      icon: Bell,
      badge: badgeCount > 0 ? badgeCount : null,
    },
    { href: "/applications", label: "Applications", icon: ListFilter },
    { href: "/calendar", label: "Calendar", icon: CalendarCheck },
    { href: "/insights", label: "Insights", icon: BarChart3 },
    { href: "/settings", label: "Settings", icon: Settings },
  ];

  return (
    <header className="sticky top-0 z-40 w-full border-b border-border/80 bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
      <div className="max-w-7xl mx-auto flex h-14 items-center justify-between px-3 sm:px-6">
        <div className="flex items-center gap-4 sm:gap-6">
          <Link
            href="/"
            className="flex items-center gap-2 font-bold text-sm sm:text-base tracking-tight shrink-0"
          >
            <div className="flex h-7 w-7 sm:h-8 sm:w-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
              <Briefcase className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
            </div>
            <span className="hidden md:inline-block">Job Tracker</span>
          </Link>

          <nav className="flex items-center space-x-1 sm:space-x-1.5 overflow-x-auto py-1 no-scrollbar">
            {navLinks.map(({ href, label, icon: Icon, badge }) => {
              const isActive = pathname === href;
              return (
                <Link
                  key={href}
                  href={href}
                  className={cn(
                    "flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 text-xs sm:text-sm font-medium rounded-md transition-colors whitespace-nowrap",
                    isActive
                      ? "bg-secondary text-foreground font-semibold"
                      : "text-muted-foreground hover:bg-muted hover:text-foreground"
                  )}
                >
                  <Icon className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                  <span>{label}</span>
                  {badge !== null && badge !== undefined && (
                    <span className="flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive text-[10px] font-extrabold text-white px-1">
                      {badge}
                    </span>
                  )}
                </Link>
              );
            })}
          </nav>
        </div>

        <button
          onClick={handleLogout}
          title="Sign out"
          className="flex items-center gap-1.5 rounded-md px-2 sm:px-2.5 py-1.5 text-xs font-medium text-muted-foreground hover:bg-muted hover:text-destructive transition-colors cursor-pointer shrink-0"
        >
          <LogOut className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Logout</span>
        </button>
      </div>
    </header>
  );
}
