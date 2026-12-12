"use client";

import React from "react";

export interface ViewToggleProps {
  view: "season" | "playoff";
  onViewChange: (view: "season" | "playoff") => void;
}

export const ViewToggle: React.FC<ViewToggleProps> = ({
  view,
  onViewChange,
}) => (
  <div className="flex gap-2 rounded-lg border border-border bg-muted p-1">
    <button
      type="button"
      onClick={() => onViewChange("season")}
      aria-pressed={view === "season"}
      className={`flex-1 rounded px-4 py-2 text-sm font-semibold transition ${
        view === "season"
          ? "bg-primary text-white"
          : "bg-transparent text-muted-foreground hover:text-foreground"
      }`}
    >
      Season Rankings
    </button>
    <button
      type="button"
      onClick={() => onViewChange("playoff")}
      aria-pressed={view === "playoff"}
      className={`flex-1 rounded px-4 py-2 text-sm font-semibold transition ${
        view === "playoff"
          ? "bg-primary text-white"
          : "bg-transparent text-muted-foreground hover:text-foreground"
      }`}
    >
      Playoff Seeding
    </button>
  </div>
);

export default ViewToggle;
