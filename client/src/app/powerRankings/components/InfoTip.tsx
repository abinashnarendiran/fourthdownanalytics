"use client";

import React from "react";

export const METRIC_INFO = {
  rank: "Position by Power Score. Exact ties are broken by all-play win %, then Points For, then actual wins, then team name.",
  seed: "Playoff seed: ordered by actual wins, with Points For as the tiebreaker.",
  team: "Fantasy team name.",
  manager: "Manager who owns the team.",
  powerScore:
    "Overall strength rating: total points + 5 per win, plus bonuses for champion (+50) and runner-up (+20), minus 30 for last place. Higher is better.",
  allPlay:
    "Record if your team played every other team each week (wins-losses). Shows true strength without schedule luck.",
  allPlayWinPct: "Share of all-play games won.",
  pointsFor: "Total points scored by the team this season.",
  trend:
    "Rank movement versus the previous update. ▲ moved up, ▼ moved down, — no change.",
  actualRecord: "Actual head-to-head wins and losses against your scheduled opponents.",
  playoffs: "Currently in a playoff spot based on actual record.",
} as const;

export interface InfoTipProps {
  text: string;
  label: string;
  align?: "left" | "center" | "right";
}

const ALIGN_CLASSES: Record<NonNullable<InfoTipProps["align"]>, string> = {
  left: "left-0",
  center: "left-1/2 -translate-x-1/2",
  right: "right-0",
};

export const InfoTip: React.FC<InfoTipProps> = ({
  text,
  label,
  align = "center",
}) => (
  <span className="group relative ml-1 inline-flex align-middle">
    <button
      type="button"
      aria-label={`About ${label}`}
      onClick={(e) => e.stopPropagation()}
      className="flex h-4 w-4 items-center justify-center rounded-full border border-border text-[10px] font-bold leading-none text-muted-foreground transition hover:text-foreground focus:outline-none focus:ring-2 focus:ring-accent"
    >
      i
    </button>
    <span
      role="tooltip"
      className={`pointer-events-none absolute top-full z-30 mt-2 hidden w-56 rounded-md border border-border bg-background p-2 text-left text-xs font-normal normal-case text-foreground shadow-lg group-focus-within:block group-hover:block ${ALIGN_CLASSES[align]}`}
    >
      {text}
    </span>
  </span>
);

export default InfoTip;
