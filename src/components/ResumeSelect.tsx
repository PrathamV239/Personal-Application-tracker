"use client";

import { useState, useEffect } from "react";

interface ResumeSelectProps {
  value: string;
  onChange: (val: string) => void;
  options: string[];
  className?: string;
}

export function ResumeSelect({
  value,
  onChange,
  options,
  className = "",
}: ResumeSelectProps) {
  const isKnown = options.includes(value);
  const [mode, setMode] = useState<"select" | "other">(
    !isKnown && value ? "other" : "select"
  );
  const [customText, setCustomText] = useState(isKnown ? "" : value);

  useEffect(() => {
    if (!options.includes(value) && value) {
      setMode("other");
      setCustomText(value);
    } else if (options.includes(value)) {
      setMode("select");
    }
  }, [value, options]);

  function handleSelectChange(e: React.ChangeEvent<HTMLSelectElement>) {
    const val = e.target.value;
    if (val === "__other__") {
      setMode("other");
      onChange(customText || "");
    } else {
      setMode("select");
      onChange(val);
    }
  }

  function handleCustomChange(e: React.ChangeEvent<HTMLInputElement>) {
    const val = e.target.value;
    setCustomText(val);
    onChange(val);
  }

  return (
    <div className={`space-y-1.5 ${className}`}>
      <select
        value={mode === "other" ? "__other__" : value}
        onChange={handleSelectChange}
        className="w-full rounded-md border border-input bg-background py-1.5 px-2 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
      >
        <option value="">None</option>
        {options.map((r) => (
          <option key={r} value={r}>
            {r}
          </option>
        ))}
        <option value="__other__">Other... (type custom)</option>
      </select>

      {mode === "other" && (
        <input
          type="text"
          value={customText}
          onChange={handleCustomChange}
          placeholder="e.g. php_dev resume"
          autoFocus
          className="w-full rounded-md border border-primary/50 bg-background py-1 px-2 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary animate-in fade-in duration-100"
        />
      )}
    </div>
  );
}

