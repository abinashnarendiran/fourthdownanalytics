"use client";

import React from "react";
import type { RankProgression } from "../calc";

export interface RankProgressionChartProps {
  progression: RankProgression[];
  teamId?: number;
  height?: number;
}

export const RankProgressionChart: React.FC<RankProgressionChartProps> = ({
  progression,
  teamId,
  height = 300,
}) => {
  if (progression.length === 0) {
    return (
      <div className="flex items-center justify-center rounded-lg border border-border bg-background py-8 text-muted-foreground">
        No weekly progression data available
      </div>
    );
  }

  const weeks = progression.map((p) => p.week);
  const minWeek = Math.min(...weeks);
  const maxWeek = Math.max(...weeks);
  const numWeeks = weeks.length;

  const allTeamIds = new Set<number>();
  progression.forEach((p) => {
    p.teams.forEach((t) => {
      allTeamIds.add(t.rosterId);
    });
  });

  const teams = Array.from(allTeamIds).sort((a, b) => a - b);
  const numTeams = teams.length;

  const padding = 40;
  const chartHeight = height - padding * 2;
  const chartWidth = Math.max(400, numWeeks * 60) - padding * 2;

  const getX = (weekIndex: number): number =>
    padding + (weekIndex / Math.max(1, numWeeks - 1)) * chartWidth;
  const getY = (rank: number): number =>
    padding + ((rank - 1) / Math.max(1, numTeams - 1)) * chartHeight;

  const colors = [
    "#3b82f6",
    "#ef4444",
    "#10b981",
    "#f59e0b",
    "#8b5cf6",
    "#ec4899",
    "#14b8a6",
    "#f97316",
  ];

  const getTeamColor = (rid: number): string => {
    const index = teams.indexOf(rid);
    return colors[index % colors.length];
  };

  const teamPolylines = teams.map((rid) => {
    const points: Array<{ x: number; y: number; weekIndex: number }> = [];

    progression.forEach((prog, weekIndex) => {
      const teamRank = prog.teams.find((t) => t.rosterId === rid)?.rank;
      if (teamRank !== undefined) {
        points.push({
          x: getX(weekIndex),
          y: getY(teamRank),
          weekIndex,
        });
      }
    });

    if (points.length === 0) return null;

    const pathData = points
      .map((p, i) => `${i === 0 ? "M" : "L"} ${p.x} ${p.y}`)
      .join(" ");

    const isHighlighted = teamId !== undefined && teamId === rid;

    return (
      <g key={rid}>
        <path
          d={pathData}
          fill="none"
          stroke={getTeamColor(rid)}
          strokeWidth={isHighlighted ? 3 : 2}
          opacity={isHighlighted ? 1 : 0.6}
          className="transition-all"
        />
        {points.map((p) => (
          <circle
            key={`${rid}-w${p.weekIndex}`}
            cx={p.x}
            cy={p.y}
            r={isHighlighted ? 4 : 2.5}
            fill={getTeamColor(rid)}
            opacity={isHighlighted ? 1 : 0.7}
          />
        ))}
      </g>
    );
  });

  return (
    <figure className="rounded-lg border border-border bg-background p-4">
      <svg
        viewBox={`0 0 ${chartWidth + padding * 2} ${height}`}
        className="w-full"
        role="img"
        aria-label={`Rank progression over ${progression.length} weeks`}
      >
        {/* Grid lines */}
        {Array.from({ length: numTeams }).map((_, i) => (
          <line
            key={`y-grid-${i}`}
            x1={padding}
            y1={getY(i + 1)}
            x2={chartWidth + padding}
            y2={getY(i + 1)}
            stroke="currentColor"
            strokeWidth="0.5"
            opacity="0.1"
            className="text-muted-foreground"
          />
        ))}
        {Array.from({ length: numWeeks }).map((_, i) => (
          <line
            key={`x-grid-${i}`}
            x1={getX(i)}
            y1={padding}
            x2={getX(i)}
            y2={chartHeight + padding}
            stroke="currentColor"
            strokeWidth="0.5"
            opacity="0.1"
            className="text-muted-foreground"
          />
        ))}

        {/* Axes */}
        <line
          x1={padding}
          y1={padding}
          x2={padding}
          y2={chartHeight + padding}
          stroke="currentColor"
          strokeWidth="1"
          className="text-muted-foreground"
        />
        <line
          x1={padding}
          y1={chartHeight + padding}
          x2={chartWidth + padding}
          y2={chartHeight + padding}
          stroke="currentColor"
          strokeWidth="1"
          className="text-muted-foreground"
        />

        {/* Y-axis labels (rank) */}
        {Array.from({ length: Math.min(5, numTeams) }).map((_, i) => {
          const rank = Math.ceil(((i / 4) * (numTeams - 1)) + 1);
          return (
            <text
              key={`y-label-${rank}`}
              x={padding - 8}
              y={getY(rank) + 4}
              textAnchor="end"
              fontSize="12"
              className="fill-muted-foreground"
            >
              {rank}
            </text>
          );
        })}

        {/* X-axis labels (weeks) */}
        {weeks.map((week) => (
          <text
            key={`x-label-week-${week}`}
            x={getX(weeks.indexOf(week))}
            y={chartHeight + padding + 20}
            textAnchor="middle"
            fontSize="12"
            className="fill-muted-foreground"
          >
            W{week}
          </text>
        ))}

        {/* Polylines */}
        {teamPolylines}
      </svg>

      {/* Legend (if highlighted team) */}
      {teamId !== undefined && (
        <figcaption className="mt-2 text-xs text-muted-foreground">
          Rank progression for weeks {minWeek}&ndash;{maxWeek} (lower is
          better). Highlighted team shown prominently.
        </figcaption>
      )}
    </figure>
  );
};

export default RankProgressionChart;
