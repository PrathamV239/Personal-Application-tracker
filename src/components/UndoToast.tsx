"use client";

import { useEffect, useState } from "react";
import { Undo2, X } from "lucide-react";

export interface ToastEntry {
  ids: string[];
  channelId: number;
  channelName: string;
  count: number;
  message: string;
}

interface UndoToastProps {
  toast: ToastEntry | null;
  onUndo: (ids: string[], channelId: number, count: number) => Promise<void>;
  onDismiss: () => void;
}

export function UndoToast({ toast, onUndo, onDismiss }: UndoToastProps) {
  const [progress, setProgress] = useState(100);
  const [undoing, setUndoing] = useState(false);

  useEffect(() => {
    if (!toast) return;
    setProgress(100);
    setUndoing(false);

    const duration = 6000;
    const interval = 50;
    const step = (interval / duration) * 100;

      // Timeout to trigger dismissal outside of state updates
      const dismissTimer = setTimeout(() => {
        onDismiss();
      }, duration);

      const progressTimer = setInterval(() => {
        setProgress((prev) => {
          if (prev <= step) {
            clearInterval(progressTimer);
            return 0;
          }
          return prev - step;
        });
      }, interval);

      return () => {
        clearTimeout(dismissTimer);
        clearInterval(progressTimer);
      };
    }, [toast, onDismiss]);

    if (!toast) return null;

    async function handleUndoClick() {
      if (!toast || undoing) return;
      setUndoing(true);
      await onUndo(toast.ids, toast.channelId, toast.count);
      onDismiss();
    }

    return (
      <div className="fixed bottom-5 right-5 z-50 max-w-sm rounded-xl border border-border bg-card p-3.5 shadow-2xl animate-in slide-in-from-bottom-5 duration-200">
        <div className="flex items-center justify-between gap-3">
          <div className="text-xs sm:text-sm font-medium text-foreground pr-2">
            {toast.message}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              onClick={handleUndoClick}
              disabled={undoing}
              className="flex items-center gap-1 rounded-md bg-secondary hover:bg-secondary/80 text-foreground px-2.5 py-1 text-xs font-semibold border border-border/80 transition-colors cursor-pointer"
            >
              <Undo2 className="h-3.5 w-3.5" />
              <span>{undoing ? "Undoing..." : "Undo"}</span>
            </button>
            <button
              onClick={onDismiss}
              className="p-1 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Progress bar */}
        <div className="mt-2.5 h-1 w-full bg-secondary rounded-full overflow-hidden">
          <div
            className="h-full bg-primary transition-all duration-75 ease-linear"
            style={{ width: `${progress}%` }}
          />
        </div>
      </div>
    );
  }
