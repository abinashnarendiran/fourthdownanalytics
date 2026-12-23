"use client";

import React from "react";
import { formatRecord, type RankedTeam } from "../calc";
import InfoTip, { METRIC_INFO } from "./InfoTip";

export interface StandingsTableProps {
  teams: RankedTeam[];
  onRowClick: (rosterId: number) => void;
  playoffSeeds?: number;
}

const formatTeamRecord = (team: RankedTeam): string =>
  formatRecord(team.actualWins, team.actualLosses, team.actualTies);

const renderTrend = (team: RankedTeam): React.ReactNode => {
  const change = Math.abs(team.rankChange ?? 0);
  if (team.trend === "▲" && change > 0) {
    return <span className="text-green-600">▲ {change}</span>;
  }
  if (team.trend === "▼" && change > 0) {
    return <span className="text-red-600">▼ {change}</span>;
  }
  return <span>—</span>;
};

export const StandingsTable: React.FC<StandingsTableProps> = ({
  teams,
  onRowClick,
  playoffSeeds,
}) => {
  if (teams.length === 0) {
    return null;
  }

  const rankLabel = playoffSeeds === undefined ? "Rank" : "Seed";
  const rankInfo =
    playoffSeeds === undefined ? METRIC_INFO.rank : METRIC_INFO.seed;
  const isInPlayoffs = (team: RankedTeam): boolean =>
    playoffSeeds !== undefined && team.rank <= playoffSeeds;

  const renderRow = (team: RankedTeam) => (
      <div
        key={team.rosterId}
        onClick={() => onRowClick(team.rosterId)}
        onKeyDown={(e) => {
          if (e.key === "Enter") onRowClick(team.rosterId);
        }}
        role="button"
        tabIndex={0}
        className="rounded-lg border border-border bg-background p-4 transition hover:bg-muted cursor-pointer space-y-2 md:hidden"
      >
        <div className="flex items-center justify-between">
          <div>
            <div className="text-sm font-bold text-foreground">
              #{team.rank} {team.teamName}
              {isInPlayoffs(team) && (
                <span className="ml-2 rounded bg-accent/10 px-1.5 py-0.5 text-xs font-semibold text-accent">
                  Playoffs
                </span>
              )}
            </div>
            <div className="text-xs text-muted-foreground">{team.owner}</div>
          </div>
          <div className="text-right">
            <div className="text-lg font-bold text-accent">
              {team.powerScore.toFixed(1)}
            </div>
            <div className="text-xs text-muted-foreground">
              Power Score
              <InfoTip
                label="Power Score"
                text={METRIC_INFO.powerScore}
                align="right"
              />
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 border-t border-border pt-2">
          <div>
            <div className="text-xs text-muted-foreground">
              Record
              <InfoTip
                label="Record"
                text={METRIC_INFO.actualRecord}
                align="left"
              />
            </div>
            <div className="text-sm font-semibold text-foreground">
              {formatTeamRecord(team)}
            </div>
          </div>
          <div>
            <div className="text-xs text-muted-foreground">
              All-Play
              <InfoTip
                label="All-Play"
                text={METRIC_INFO.allPlay}
                align="left"
              />
            </div>
            <div className="text-sm font-semibold text-foreground">
              {team.allPlayWins}–{team.allPlayLosses}
              {team.allPlayTies > 0 ? `–${team.allPlayTies}` : ""}
            </div>
          </div>
          <div>
            <div className="text-xs text-muted-foreground">
              Points For
              <InfoTip label="Points For" text={METRIC_INFO.pointsFor} />
            </div>
            <div className="text-sm font-semibold text-foreground">
              {team.pointsFor.toFixed(0)}
            </div>
          </div>
          <div>
            <div className="text-xs text-muted-foreground">
              Trend
              <InfoTip label="Trend" text={METRIC_INFO.trend} align="right" />
            </div>
            <div className="text-sm font-semibold text-foreground">
              {renderTrend(team)}
            </div>
          </div>
        </div>
      </div>
  );

  return (
    <div className="space-y-3 md:space-y-0">
      {/* Mobile view */}
      <div className="space-y-3 md:hidden">{teams.map(renderRow)}</div>

      {/* Desktop table */}
      <div className="hidden overflow-x-auto rounded-lg border border-border md:block">
        <table className="w-full">
          <thead>
            <tr className="border-b border-border bg-muted">
              <th className="px-4 py-3 text-left text-xs font-semibold text-muted-foreground">
                {rankLabel}
                <InfoTip label={rankLabel} text={rankInfo} align="left" />
              </th>
              <th className="px-4 py-3 text-left text-xs font-semibold text-muted-foreground">
                Team
                <InfoTip label="Team" text={METRIC_INFO.team} />
              </th>
              <th className="px-4 py-3 text-left text-xs font-semibold text-muted-foreground">
                Manager
                <InfoTip label="Manager" text={METRIC_INFO.manager} />
              </th>
              <th className="px-4 py-3 text-right text-xs font-semibold text-muted-foreground">
                Power Score
                <InfoTip label="Power Score" text={METRIC_INFO.powerScore} />
              </th>
              <th className="px-4 py-3 text-center text-xs font-semibold text-muted-foreground">
                Record
                <InfoTip label="Record" text={METRIC_INFO.actualRecord} />
              </th>
              <th className="px-4 py-3 text-center text-xs font-semibold text-muted-foreground">
                All-Play
                <InfoTip label="All-Play" text={METRIC_INFO.allPlay} />
              </th>
              <th className="px-4 py-3 text-right text-xs font-semibold text-muted-foreground">
                Points For
                <InfoTip label="Points For" text={METRIC_INFO.pointsFor} />
              </th>
              <th className="px-4 py-3 text-right text-xs font-semibold text-muted-foreground">
                Trend
                <InfoTip label="Trend" text={METRIC_INFO.trend} align="right" />
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {teams.map((team) => (
              <tr
                key={team.rosterId}
                onClick={() => onRowClick(team.rosterId)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") onRowClick(team.rosterId);
                }}
                role="button"
                tabIndex={0}
                className="transition hover:bg-muted cursor-pointer"
              >
                  <td className="px-4 py-3 text-sm font-bold text-foreground">
                    #{team.rank}
                  </td>
                  <td className="px-4 py-3 text-sm font-semibold text-foreground">
                  {team.teamName}
                  {isInPlayoffs(team) && (
                    <span className="ml-2 rounded bg-accent/10 px-1.5 py-0.5 text-xs font-semibold text-accent">
                      Playoffs
                    </span>
                  )}
                  </td>
                  <td className="px-4 py-3 text-sm text-muted-foreground">
                    {team.owner}
                  </td>
                  <td className="px-4 py-3 text-right text-sm font-bold text-accent">
                    {team.powerScore.toFixed(1)}
                  </td>
                  <td className="px-4 py-3 text-center text-sm text-foreground">
                    {formatTeamRecord(team)}
                  </td>
                  <td className="px-4 py-3 text-center text-sm text-foreground">
                    {team.allPlayWins}–{team.allPlayLosses}
                    {team.allPlayTies > 0 ? `–${team.allPlayTies}` : ""}
                  </td>
                  <td className="px-4 py-3 text-right text-sm text-foreground">
                    {team.pointsFor.toFixed(0)}
                  </td>
                  <td className="px-4 py-3 text-right text-sm text-muted-foreground">
                    {renderTrend(team)}
                  </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default StandingsTable;
