"use client";

import React from "react";

type HowItsCalculatedProps = Record<string, never>;

export const HowItsCalculated: React.FC<HowItsCalculatedProps> = () => (
  <details className="rounded-lg border border-border bg-background p-4">
    <summary className="cursor-pointer select-none font-semibold text-foreground hover:text-accent">
      How Power Scores Are Calculated
    </summary>
    <div className="mt-4 space-y-3 text-sm text-muted-foreground">
      <div>
        <p className="font-semibold text-foreground">Formula</p>
        <p className="mt-1 font-mono text-xs">
          Power Score = Total Points + (5 &times; Wins) + Badge Bonuses
        </p>
      </div>

      <div>
        <p className="font-semibold text-foreground">Points and Wins</p>
        <ul className="mt-1 list-inside space-y-1 text-xs">
          <li>• Total Points: every point your starters scored (1 point each)</li>
          <li>
            • Record: each win in your actual head-to-head record adds 5
            points, so winning games counts directly toward your score
          </li>
        </ul>
      </div>

      <div>
        <p className="font-semibold text-foreground">Badge Bonuses</p>
        <ul className="mt-1 list-inside space-y-1 text-xs">
          <li>• Champion: +50</li>
          <li>• Runner-Up: +20</li>
          <li>• Last Place: &minus;30</li>
          <li>• Badges are awarded once the season is complete</li>
        </ul>
      </div>

      <div>
        <p className="font-semibold text-foreground">Records</p>
        <ul className="mt-1 list-inside space-y-1 text-xs">
          <li>
            • Record: actual head-to-head wins and losses. Losses are weeks
            played minus wins; a tie counts as half a win.
          </li>
          <li>
            • All-Play: wins and losses against every other team each week,
            shown for context. It does not change the Power Score.
          </li>
        </ul>
      </div>

      <div>
        <p className="font-semibold text-foreground">Tie-Breaking</p>
        <p className="mt-1 text-xs">
          Only used when two Power Scores are exactly equal:
        </p>
        <ol className="mt-1 list-inside space-y-1 text-xs">
          <li>1. All-Play Win %</li>
          <li>2. Points For</li>
          <li>3. Actual Wins (W-L-T record)</li>
          <li>4. Team Name (A–Z)</li>
        </ol>
      </div>

      <div>
        <p className="font-semibold text-foreground">Playoff Seeding</p>
        <ul className="mt-1 list-inside space-y-1 text-xs">
          <li>• Seeded by actual record (wins, then ties)</li>
          <li>• Tie-break by Points For</li>
          <li>• The league&apos;s configured number of teams are marked as in the playoffs</li>
        </ul>
      </div>
    </div>
  </details>
);

export default HowItsCalculated;
