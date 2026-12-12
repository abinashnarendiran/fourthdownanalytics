"use client";

import React, { useEffect, useRef } from "react";
import { formatRecord, type RankedTeam } from "../calc";
import InfoTip, { METRIC_INFO } from "./InfoTip";

export interface TeamQuickViewDrawerProps {
  team: RankedTeam | null;
  open: boolean;
  onClose: () => void;
}

export const TeamQuickViewDrawer: React.FC<TeamQuickViewDrawerProps> = ({
  team,
  open,
  onClose,
}) => {
  const dialogRef = useRef<HTMLDivElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (open) {
      previousFocusRef.current = document.activeElement as HTMLElement;
      dialogRef.current?.focus();
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "unset";
      previousFocusRef.current?.focus();
    }

    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape" && open) {
        onClose();
      }
    };

    if (open) {
      document.addEventListener("keydown", handleEscape);
    }

    return () => {
      document.removeEventListener("keydown", handleEscape);
      document.body.style.overflow = "unset";
    };
  }, [open, onClose]);

  if (!open || !team) {
    return null;
  }

  const allPlayTotal =
    team.allPlayWins + team.allPlayLosses + team.allPlayTies;
  const allPlayPct =
    allPlayTotal > 0
      ? ((team.allPlayWins / allPlayTotal) * 100).toFixed(1)
      : "—";

  const badges = [];
  if (team.championship) badges.push("🏆 Champion");
  if (team.runnerUp) badges.push("🥈 Runner-Up");
  if (team.lastPlace) badges.push("📉 Last Place");

  return (
    <>
      {/* Backdrop */}
      <div
        className="fixed inset-0 z-40 bg-black/50 transition"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Drawer */}
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={`Quick view: ${team.teamName}`}
        tabIndex={-1}
        className="fixed right-0 top-0 z-50 h-screen w-full max-w-sm overflow-y-auto bg-background shadow-lg transition duration-300"
      >
        <div className="flex items-center justify-between border-b border-border px-6 py-4">
          <h2 className="text-xl font-bold text-foreground">Quick View</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close drawer"
            className="rounded-md p-2 text-muted-foreground transition hover:bg-muted hover:text-foreground focus:outline-none focus:ring-2 focus:ring-accent"
          >
            <span aria-hidden="true">✕</span>
          </button>
        </div>

        <div className="space-y-6 px-6 py-6">
          {/* Team Header */}
          <div>
            <div className="text-3xl font-bold text-accent">
              #{team.rank}
            </div>
            <h3 className="mt-2 text-2xl font-bold text-foreground">
              {team.teamName}
            </h3>
            <p className="text-sm text-muted-foreground">{team.owner}</p>
          </div>

          {/* Power Score */}
          <div className="rounded-lg bg-muted p-4">
            <p className="text-xs text-muted-foreground">
              Power Score
              <InfoTip
                label="Power Score"
                text={METRIC_INFO.powerScore}
                align="left"
              />
            </p>
            <p className="mt-1 text-3xl font-bold text-accent">
              {team.powerScore.toFixed(1)}
            </p>
          </div>

          {/* Total Points */}
          <div className="grid grid-cols-2 gap-4">
            <div className="rounded-lg border border-border p-3">
              <p className="text-xs text-muted-foreground">
                Total Points
                <InfoTip
                  label="Total Points"
                  text={METRIC_INFO.pointsFor}
                  align="left"
                />
              </p>
              <p className="mt-2 text-2xl font-bold text-foreground">
                {team.pointsFor.toFixed(0)}
              </p>
            </div>

            <div className="rounded-lg border border-border p-3">
              <p className="text-xs text-muted-foreground">
                Actual Record
                <InfoTip
                  label="Actual Record"
                  text={METRIC_INFO.actualRecord}
                  align="right"
                />
              </p>
              <p className="mt-2 text-lg font-bold text-foreground">
                {formatRecord(team.actualWins, team.actualLosses, team.actualTies)}
              </p>
            </div>
          </div>

          {/* All-Play Record */}
          <div>
            <p className="text-xs text-muted-foreground">
              All-Play Record
              <InfoTip
                label="All-Play Record"
                text={METRIC_INFO.allPlay}
                align="left"
              />
            </p>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <div className="rounded-lg bg-green-50 dark:bg-green-950/30 p-3">
                <p className="text-xs text-green-700 dark:text-green-400">
                  Wins
                </p>
                <p className="text-2xl font-bold text-green-600 dark:text-green-400">
                  {team.allPlayWins}
                </p>
              </div>
              <div className="rounded-lg bg-red-50 dark:bg-red-950/30 p-3">
                <p className="text-xs text-red-700 dark:text-red-400">Losses</p>
                <p className="text-2xl font-bold text-red-600 dark:text-red-400">
                  {team.allPlayLosses}
                </p>
              </div>
            </div>
            {team.allPlayTies > 0 && (
              <div className="mt-2 rounded-lg bg-muted p-3">
                <p className="text-xs text-muted-foreground">Ties</p>
                <p className="text-lg font-bold text-foreground">
                  {team.allPlayTies}
                </p>
              </div>
            )}
            <p className="mt-3 text-sm font-semibold text-foreground">
              Win Rate:{" "}
              <span className="text-accent">{allPlayPct}%</span>
              <InfoTip
                label="Win Rate"
                text={METRIC_INFO.allPlayWinPct}
                align="left"
              />
            </p>
          </div>

          {/* Badges */}
          {badges.length > 0 && (
            <div>
              <p className="text-xs text-muted-foreground">Achievements</p>
              <div className="mt-2 space-y-2">
                {badges.map((badge, i) => (
                  <div
                    key={i}
                    className="rounded-lg border border-accent/20 bg-accent/5 px-3 py-2 text-sm font-semibold text-accent"
                  >
                    {badge}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Close button */}
          <button
            type="button"
            onClick={onClose}
            className="w-full rounded-lg bg-primary px-4 py-3 font-semibold text-white transition hover:opacity-90 focus:outline-none focus:ring-2 focus:ring-accent focus:ring-offset-2"
          >
            Close
          </button>
        </div>
      </div>
    </>
  );
};

export default TeamQuickViewDrawer;
