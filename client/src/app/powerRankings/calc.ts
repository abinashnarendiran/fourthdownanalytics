/**
 * Pure calculation logic for Power Rankings.
 * No React, no side effects, fully testable.
 */

export interface WeeklyTeamScore {
  week: number;
  starterPoints: number;
  wins: number;
  losses: number;
  ties: number;
}

export interface RankedTeam {
  rosterId: number;
  teamName: string;
  owner: string;
  actualWins: number;
  actualLosses: number;
  actualTies: number;
  pointsFor: number;
  powerScore: number;
  rank: number;
  allPlayWins: number;
  allPlayLosses: number;
  allPlayTies: number;
  championship: boolean;
  runnerUp: boolean;
  lastPlace: boolean;
  weeklyProgression: Array<{ week: number; rank: number }>;
  trend?: string;
  rankChange?: number;
}

export interface RankProgression {
  week: number;
  teams: Array<{ rosterId: number; rank: number }>;
}

export interface SeasonTotalsInput {
  rosterId: number;
  actualWins: number;
  expectedWins: number;
}

export interface DerivedRecords {
  actualLosses: number;
  allPlayWins: number;
  allPlayLosses: number;
}

/**
 * Formats an actual W-L(-T) record. Half-wins (ties) show one decimal.
 */
export function formatRecord(wins: number, losses: number, ties = 0): string {
  const fmt = (n: number): string =>
    Number.isInteger(n) ? String(n) : n.toFixed(1);
  const tieSuffix = ties > 0 ? `–${fmt(ties)}` : "";
  return `${fmt(wins)}–${fmt(losses)}${tieSuffix}`;
}

/**
 * Derives losses and all-play records from season totals.
 * Each completed week adds exactly one win (or two half-wins) across the
 * league, so weeks played = total actual wins * 2 / team count.
 * expectedWins is the sum of weekly allPlayWins / (teams - 1).
 */
export function deriveRecords(
  totals: SeasonTotalsInput[],
): Map<number, DerivedRecords> {
  const result = new Map<number, DerivedRecords>();
  const teamCount = totals.length;
  const sumWins = totals.reduce((sum, t) => sum + (t.actualWins || 0), 0);
  const weeksPlayed =
    teamCount > 0 ? Math.max(0, Math.round((sumWins * 2) / teamCount)) : 0;
  const opponents = Math.max(0, teamCount - 1);

  totals.forEach((t) => {
    const actualWins = Number.isFinite(t.actualWins) ? t.actualWins : 0;
    const expected = Number.isFinite(t.expectedWins) ? t.expectedWins : 0;
    const games = weeksPlayed * opponents;
    const allPlayWins = Math.min(
      games,
      Math.max(0, Math.round(expected * opponents)),
    );
    result.set(t.rosterId, {
      actualLosses: Math.max(0, weeksPlayed - actualWins),
      allPlayWins,
      allPlayLosses: games - allPlayWins,
    });
  });

  return result;
}

/**
 * Compute weighted moving average of starter points.
 * Linear recency weights: earlier weeks lower, most recent week highest.
 * Returns 0 if no weeks or all points are 0.
 */
export function computeWMA(weeklyPoints: number[]): number {
  if (weeklyPoints.length === 0) return 0;

  const nonZeroPoints = weeklyPoints.filter((p) => !Number.isNaN(p) && p >= 0);
  if (nonZeroPoints.length === 0) return 0;

  const weights = nonZeroPoints.map((_, i) => i + 1);
  const totalWeight = weights.reduce((sum, w) => sum + w, 0);

  const weightedSum = nonZeroPoints.reduce(
    (sum, p, i) => sum + p * weights[i],
    0,
  );
  return weightedSum / totalWeight;
}

/**
 * Normalize WMA to 0-100 scale based on league max.
 * If max is 0 or missing, returns 0.
 */
export function normalizeScore(value: number, leagueMax: number): number {
  if (leagueMax <= 0) return 0;
  const normalized = (value / leagueMax) * 100;
  return Math.max(0, Math.min(100, normalized));
}

/**
 * Compute all-play win percentage.
 * Assumes each week, team plays every other team once.
 * Returns 0 if no completed matchups.
 */
export function computeAllPlayWinPercentage(
  teamWeeklyScores: WeeklyTeamScore[],
  allTeamsWeeklyScores: Map<number, WeeklyTeamScore[]>,
): {
  wins: number;
  losses: number;
  ties: number;
  percentage: number;
} {
  let totalWins = 0;
  let totalLosses = 0;
  let totalTies = 0;

  teamWeeklyScores.forEach(({ week, starterPoints }) => {
    const oppositionScores = Array.from(allTeamsWeeklyScores.values())
      .map((scores) => scores.find((s) => s.week === week))
      .filter(
        (score): score is WeeklyTeamScore =>
          score !== undefined && score.starterPoints >= 0,
      );

    oppositionScores.forEach(({ starterPoints: opponentPoints }) => {
      if (starterPoints > opponentPoints) {
        totalWins += 1;
      } else if (starterPoints < opponentPoints) {
        totalLosses += 1;
      } else {
        totalTies += 1;
      }
    });
  });

  const totalMatchups = totalWins + totalLosses + totalTies;
  const percentage = totalMatchups > 0 ? (totalWins / totalMatchups) * 100 : 0;

  return {
    wins: totalWins,
    losses: totalLosses,
    ties: totalTies,
    percentage: Math.max(0, Math.min(100, percentage)),
  };
}

/**
 * Compute Power Score: 70% WMA starter points + 30% all-play win %.
 * Both components normalized to 0-100 scale.
 */
export function computePowerScore(
  wmaStarterPoints: number,
  allPlayWinPercentage: number,
): number {
  return 0.7 * wmaStarterPoints + 0.3 * allPlayWinPercentage;
}

/**
 * Compare two teams for ranking. Deterministic tie-breaking:
 * 1. All-play win % (desc)
 * 2. Points For (desc)
 * 3. Actual record: wins (desc), ties (desc)
 * 4. Team name A-Z (asc)
 */
export function compareTeams(a: RankedTeam, b: RankedTeam): number {
  // All-play win % (desc)
  const totalAllPlayGames = a.allPlayWins + a.allPlayLosses + a.allPlayTies;
  const allPlayPctA =
    totalAllPlayGames > 0 ? (a.allPlayWins / totalAllPlayGames) * 100 : 0;
  const totalAllPlayGamesB = b.allPlayWins + b.allPlayLosses + b.allPlayTies;
  const allPlayPctB =
    totalAllPlayGamesB > 0 ? (b.allPlayWins / totalAllPlayGamesB) * 100 : 0;
  if (Math.abs(allPlayPctA - allPlayPctB) > 0.01) {
    return allPlayPctB - allPlayPctA;
  }

  // Points For (desc)
  if (a.pointsFor !== b.pointsFor) {
    return b.pointsFor - a.pointsFor;
  }

  // Actual wins (desc)
  if (a.actualWins !== b.actualWins) {
    return b.actualWins - a.actualWins;
  }

  // Actual ties (desc)
  if (a.actualTies !== b.actualTies) {
    return b.actualTies - a.actualTies;
  }

  // Team name A-Z (asc)
  return a.teamName.localeCompare(b.teamName);
}

/**
 * Rank teams by Power Score and apply deterministic tie-breaking.
 */
export function rankTeams(teams: RankedTeam[]): RankedTeam[] {
  const sorted = [...teams].sort((a, b) => {
    const psScore = b.powerScore - a.powerScore;
    if (Math.abs(psScore) > 0.01) return psScore;
    return compareTeams(a, b);
  });

  return sorted.map((team, i) => ({
    ...team,
    rank: i + 1,
  }));
}

/**
 * Compute rank progression: for each week, calculate ranks as if season ended that week.
 * Returns array of { week, teams: [{ rosterId, rank }] }.
 */
export function computeRankProgression(
  allTeamIds: number[],
  allTeamsWeeklyScores: Map<number, WeeklyTeamScore[]>,
  teamMetadata: Map<
    number,
    {
      teamName: string;
      owner: string;
      championship: boolean;
      runnerUp: boolean;
      lastPlace: boolean;
    }
  >,
): RankProgression[] {
  const completedWeeks = new Set<number>();
  allTeamsWeeklyScores.forEach((scores) => {
    scores.forEach(({ week }) => {
      completedWeeks.add(week);
    });
  });

  const sortedWeeks = Array.from(completedWeeks).sort((a, b) => a - b);
  if (sortedWeeks.length === 0) return [];

  const progressions: RankProgression[] = [];

  sortedWeeks.forEach((upToWeek) => {
    const teamsAtWeek: RankedTeam[] = allTeamIds.map((rosterId) => {
      const weekly = (allTeamsWeeklyScores.get(rosterId) || []).filter(
        (w) => w.week <= upToWeek,
      );
      const pointsByWeek = weekly.map((w) => w.starterPoints);
      const wma = computeWMA(pointsByWeek);

      const maxWMA = Math.max(
        ...Array.from(allTeamsWeeklyScores.values())
          .flatMap((scores) =>
            scores
              .filter((s) => s.week <= upToWeek)
              .map((s) => s.starterPoints),
          )
          .reduce((acc, points) => {
            acc.push(points);
            return acc;
          }, [] as number[]),
        1,
      );

      const normalizedWMA = normalizeScore(wma, maxWMA);

      const allPlayRecord = computeAllPlayWinPercentage(
        weekly,
        allTeamsWeeklyScores,
      );

      const powerScore = computePowerScore(
        normalizedWMA,
        allPlayRecord.percentage,
      );

      const metadata = teamMetadata.get(rosterId);

      return {
        rosterId,
        teamName: metadata?.teamName || `Team ${rosterId}`,
        owner: metadata?.owner || "Unknown",
        actualWins: 0,
        actualLosses: 0,
        actualTies: 0,
        pointsFor: pointsByWeek.reduce((sum, p) => sum + p, 0),
        powerScore,
        rank: 0,
        allPlayWins: allPlayRecord.wins,
        allPlayLosses: allPlayRecord.losses,
        allPlayTies: allPlayRecord.ties,
        championship: metadata?.championship || false,
        runnerUp: metadata?.runnerUp || false,
        lastPlace: metadata?.lastPlace || false,
        weeklyProgression: [],
      };
    });

    const ranked = rankTeams(teamsAtWeek);
    progressions.push({
      week: upToWeek,
      teams: ranked.map((t) => ({ rosterId: t.rosterId, rank: t.rank })),
    });
  });

  return progressions;
}

/**
 * Compute trend delta: rank change from previous week.
 * Returns object with trend symbol (▲/▼/—) and numeric delta.
 */
export function computeTrendDelta(
  currentRank: number,
  previousRank: number | null,
): { symbol: string; delta: number } {
  if (previousRank === null || previousRank === undefined) {
    return { symbol: "—", delta: 0 };
  }

  const delta = previousRank - currentRank;
  if (delta > 0) {
    return { symbol: "▲", delta };
  }
  if (delta < 0) {
    return { symbol: "▼", delta: Math.abs(delta) };
  }
  return { symbol: "—", delta: 0 };
}

/**
 * Seed teams for playoffs by actual record.
 * Tie-break by Points For.
 */
export function seedForPlayoffs(
  teams: RankedTeam[],
  numSeeds: number,
): RankedTeam[] {
  const sorted = [...teams].sort((a, b) => {
    // Sort by actual record (wins desc, ties desc)
    if (a.actualWins !== b.actualWins) {
      return b.actualWins - a.actualWins;
    }
    if (a.actualTies !== b.actualTies) {
      return b.actualTies - a.actualTies;
    }
    // Tie-break by Points For
    if (a.pointsFor !== b.pointsFor) {
      return b.pointsFor - a.pointsFor;
    }
    // Fall back to team name
    return a.teamName.localeCompare(b.teamName);
  });

  return sorted.slice(0, numSeeds).map((team, i) => ({
    ...team,
    rank: i + 1,
  }));
}
