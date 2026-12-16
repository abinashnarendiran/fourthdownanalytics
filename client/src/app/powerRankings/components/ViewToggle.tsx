"use client";

import React from "react";

export interface ViewToggleProps {
  view: "season" | "playoff";
  onViewChange: (view: "season" | "playoff") => void;
  playoffTeams?: number;
}

export const ViewToggle: React.FC<ViewToggleProps> = ({
  view,
  onViewChange,
  playoffTeams = 1,
}) => {
  const hasPlayoffSpots = playoffTeams > 0;

  return (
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
        disabled={!hasPlayoffSpots}
        aria-pressed={hasPlayoffSpots && view === "playoff"}
        className={`flex-1 rounded px-4 py-2 text-sm font-semibold transition ${
          hasPlayoffSpots && view === "playoff"
            ? "bg-primary text-white"
            : "bg-transparent text-muted-foreground hover:text-foreground"
        } disabled:cursor-not-allowed disabled:opacity-50`}
      >
        Playoff Seeding
      </button>
    </div>
  );
};

export default ViewToggle;
