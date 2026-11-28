"use client";

import { useState } from "react";
import { Channel } from "@/db/schema";
import { MainPageData } from "@/actions/main-page";
import {
  createDetailedEntry,
  createBatchJobBoardEntries,
  deleteEntries,
} from "@/actions/entries";
import { TopStrip } from "./TopStrip";
import { DetailedCard } from "./cards/DetailedCard";
import { EasyApplyCard } from "./cards/EasyApplyCard";
import { JobBoardsCard } from "./cards/JobBoardsCard";
import { BeforeBedChecklist } from "./BeforeBedChecklist";
import { UndoToast, ToastEntry } from "./UndoToast";

interface MainPageClientProps {
  initialData: MainPageData;
}

export function MainPageClient({ initialData }: MainPageClientProps) {
  const [channelCounts, setChannelCounts] = useState<Record<number, number>>(
    initialData.channelCountsToday
  );
  const [todayTotal, setTodayTotal] = useState<number>(initialData.todayTotal);
  const [activeToast, setActiveToast] = useState<ToastEntry | null>(null);

  const channelsById = new Map<number, Channel>(
    initialData.channels.map((c) => [c.id, c])
  );

  // Group channels by card name
  const cardsMap = new Map<string, Channel[]>();
  for (const ch of initialData.channels) {
    const list = cardsMap.get(ch.card) || [];
    list.push(ch);
    cardsMap.set(ch.card, list);
  }

  // Handle Detailed Form Submit (Cold email, Cold DM, LinkedIn apply, Career page)
  async function handleDetailedSubmit(formData: {
    channelId: number;
    company: string;
    role?: string;
    contact?: string;
    jobUrl?: string;
    jdText?: string;
    resume?: string;
    foundVia?: string;
    notes?: string;
    remindFollowup?: boolean;
  }) {
    const channel = channelsById.get(formData.channelId);
    if (!channel) return;

    // Optimistic update
    setChannelCounts((prev) => ({
      ...prev,
      [formData.channelId]: (prev[formData.channelId] || 0) + 1,
    }));
    if (channel.countsAsApplication) {
      setTodayTotal((prev) => prev + 1);
    }

    try {
      const entry = await createDetailedEntry(formData);

      setActiveToast({
        ids: [entry.id],
        channelId: formData.channelId,
        channelName: channel.name,
        count: 1,
        message: `Logged ${formData.company} (${channel.name})`,
      });
    } catch (err) {
      // Rollback
      setChannelCounts((prev) => ({
        ...prev,
        [formData.channelId]: Math.max(0, (prev[formData.channelId] || 1) - 1),
      }));
      if (channel.countsAsApplication) {
        setTodayTotal((prev) => Math.max(0, prev - 1));
      }
      console.error("Detailed entry failed:", err);
    }
  }

  // Handle Easy Apply Submit
  async function handleEasyApplySubmit(formData: {
    channelId: number;
    company?: string;
    resume?: string;
    notes?: string;
  }) {
    const channel = channelsById.get(formData.channelId);
    if (!channel) return;

    // Optimistic update
    setChannelCounts((prev) => ({
      ...prev,
      [formData.channelId]: (prev[formData.channelId] || 0) + 1,
    }));
    if (channel.countsAsApplication) {
      setTodayTotal((prev) => prev + 1);
    }

    try {
      const entry = await createDetailedEntry(formData);

      setActiveToast({
        ids: [entry.id],
        channelId: formData.channelId,
        channelName: channel.name,
        count: 1,
        message: formData.company
          ? `Logged ${formData.company} (Easy apply)`
          : `+1 Easy Apply logged`,
      });
    } catch (err) {
      // Rollback
      setChannelCounts((prev) => ({
        ...prev,
        [formData.channelId]: Math.max(0, (prev[formData.channelId] || 1) - 1),
      }));
      if (channel.countsAsApplication) {
        setTodayTotal((prev) => Math.max(0, prev - 1));
      }
      console.error("Easy apply failed:", err);
    }
  }

  // Handle Batch Job Board Log
  async function handleBatchJobBoardLog(
    channelId: number,
    items: { company: string | null; role: string | null }[],
    resume: string
  ) {
    const channel = channelsById.get(channelId);
    if (!channel) return;

    const countToAdd = items.length > 0 ? items.length : 1;

    // Optimistic update
    setChannelCounts((prev) => ({
      ...prev,
      [channelId]: (prev[channelId] || 0) + countToAdd,
    }));
    if (channel.countsAsApplication) {
      setTodayTotal((prev) => prev + countToAdd);
    }

    try {
      const res = await createBatchJobBoardEntries({
        channelId,
        items,
        resume,
      });

      setActiveToast({
        ids: res.insertedIds,
        channelId,
        channelName: channel.name,
        count: res.count,
        message: `Logged ${res.count} ${res.count === 1 ? "application" : "applications"
          } to ${channel.name}`,
      });
    } catch (err) {
      // Rollback
      setChannelCounts((prev) => ({
        ...prev,
        [channelId]: Math.max(0, (prev[channelId] || countToAdd) - countToAdd),
      }));
      if (channel.countsAsApplication) {
        setTodayTotal((prev) => Math.max(0, prev - countToAdd));
      }
      console.error("Batch job board logging failed:", err);
    }
  }

  // Handle Undo (single or batch)
  async function handleUndo(ids: string[], channelId: number, count: number) {
    const channel = channelsById.get(channelId);
    if (!channel) return;

    // Optimistic decrement
    setChannelCounts((prev) => ({
      ...prev,
      [channelId]: Math.max(0, (prev[channelId] || count) - count),
    }));
    if (channel.countsAsApplication) {
      setTodayTotal((prev) => Math.max(0, prev - count));
    }

    try {
      await deleteEntries(ids);
    } catch (err) {
      console.error("Undo failed:", err);
    }
  }

  // Card specific channels
  const coldEmailChannel = (cardsMap.get("Cold email") || [])[0];
  const coldDmChannel = (cardsMap.get("Cold DM") || [])[0];
  const easyApplyChannel = (cardsMap.get("Easy apply") || [])[0];
  const linkedInChannel = (cardsMap.get("LinkedIn") || []).find((c) => c.active);
  const careerPageChannel = (cardsMap.get("Career page") || [])[0];
  const jobBoardChannels = (cardsMap.get("Job boards") || []).filter((c) => c.active);

  return (
    <div className="space-y-7">
      {/* 1. Top Strip */}
      <TopStrip
        todayTotal={todayTotal}
        dailyTarget={initialData.settings.dailyTarget}
        currentStreak={initialData.currentStreak}
        openDueCount={initialData.openDueCount}
        followedUpCountToday={initialData.followedUpCountToday}
      />

      {/* 2. Main Channel Cards Grid */}
      <div>
        <h2 className="text-base font-bold tracking-tight text-foreground mb-3 flex items-center gap-2">
          <span>Outreach & Applications</span>
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {/* Cold email */}
          {coldEmailChannel && (
            <DetailedCard
              cardName="Cold email"
              channel={coldEmailChannel}
              count={channelCounts[coldEmailChannel.id] || 0}
              resumes={initialData.settings.resumes}
              foundViaOptions={initialData.settings.foundViaOptions}
              onSubmit={handleDetailedSubmit}
            />
          )}

          {/* Cold DM */}
          {coldDmChannel && (
            <DetailedCard
              cardName="Cold DM"
              channel={coldDmChannel}
              count={channelCounts[coldDmChannel.id] || 0}
              resumes={initialData.settings.resumes}
              foundViaOptions={initialData.settings.foundViaOptions}
              onSubmit={handleDetailedSubmit}
            />
          )}

          {/* Easy apply */}
          {easyApplyChannel && (
            <EasyApplyCard
              channel={easyApplyChannel}
              count={channelCounts[easyApplyChannel.id] || 0}
              resumes={initialData.settings.resumes}
              onSubmit={handleEasyApplySubmit}
            />
          )}

          {/* LinkedIn apply */}
          {linkedInChannel && (
            <DetailedCard
              cardName="LinkedIn"
              channel={linkedInChannel}
              count={channelCounts[linkedInChannel.id] || 0}
              resumes={initialData.settings.resumes}
              foundViaOptions={initialData.settings.foundViaOptions}
              onSubmit={handleDetailedSubmit}
            />
          )}

          {/* Career page */}
          {careerPageChannel && (
            <DetailedCard
              cardName="Career page"
              channel={careerPageChannel}
              count={channelCounts[careerPageChannel.id] || 0}
              resumes={initialData.settings.resumes}
              foundViaOptions={initialData.settings.foundViaOptions}
              onSubmit={handleDetailedSubmit}
            />
          )}

          {/* Job Boards Card (full width in grid) */}
          {jobBoardChannels.length > 0 && (
            <JobBoardsCard
              channels={jobBoardChannels}
              channelCounts={channelCounts}
              resumes={initialData.settings.resumes}
              onBatchLog={handleBatchJobBoardLog}
            />
          )}
        </div>
      </div>

      {/* 3. Before Bed Checklist Section */}
      <BeforeBedChecklist initialItems={initialData.checklist} />

      {/* Floating Undo Notification */}
      <UndoToast
        toast={activeToast}
        onUndo={handleUndo}
        onDismiss={() => setActiveToast(null)}
      />
    </div>
  );
}
