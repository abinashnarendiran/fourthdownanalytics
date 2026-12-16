import { describe, it, expect } from "vitest";
import { makeRankedTeam } from "@/test/fixtures";
import {
  computeRankProgression,
  computeWMA,
  normalizeScore,
  computeAllPlayWinPercentage,
  computePowerScore,
  compareTeams,
  rankTeams,
  computeTrendDelta,
  seedForPlayoffs,
  deriveRecords,
  formatRecord,
  type RankedTeam,
  type WeeklyTeamScore,
} from "./calc";

describe("formatRecord", () => {
  it("formats whole and half-win records", () => {
    expect(formatRecord(8, 5)).toBe("8–5");
    expect(formatRecord(7.5, 5.5)).toBe("7.5–5.5");
    expect(formatRecord(8, 5, 1)).toBe("8–5–1");
  });
});

describe("deriveRecords", () => {
  it("derives losses and all-play record from season totals", () => {
    // 4 teams, 2 weeks played: total actual wins = 4
    const records = deriveRecords([
      { rosterId: 1, actualWins: 2, expectedWins: 2 },
      { rosterId: 2, actualWins: 1, expectedWins: 1 },
      { rosterId: 3, actualWins: 1, expectedWins: 0.5 },
      { rosterId: 4, actualWins: 0, expectedWins: 0.5 },
    ]);
    expect(records.get(1)).toEqual({
      actualLosses: 0,
      allPlayWins: 6,
      allPlayLosses: 0,
    });
    expect(records.get(4)).toEqual({
      actualLosses: 2,
      allPlayWins: 2,
      allPlayLosses: 4,
    });
  });

  it("returns zeros with no teams or no completed weeks", () => {
    expect(deriveRecords([]).size).toBe(0);
    const records = deriveRecords([
      { rosterId: 1, actualWins: 0, expectedWins: 0 },
      { rosterId: 2, actualWins: 0, expectedWins: 0 },
    ]);
    expect(records.get(1)).toEqual({
      actualLosses: 0,
      allPlayWins: 0,
      allPlayLosses: 0,
    });
  });
});

describe("calc.ts", () => {
  describe("computeWMA", () => {
    it("returns 0 for empty array", () => {
      expect(computeWMA([])).toBe(0);
    });

    it("returns 0 if all points are negative or NaN", () => {
      expect(computeWMA([-10, -5])).toBe(0);
      expect(computeWMA([NaN, NaN])).toBe(0);
    });

    it("computes weighted moving average with linear recency weights", () => {
      const points = [10, 20, 30];
      const wma = computeWMA(points);
      const expected = (10 * 1 + 20 * 2 + 30 * 3) / (1 + 2 + 3);
      expect(wma).toBeCloseTo(expected, 2);
    });

    it("filters negative values", () => {
      const points = [10, -5, 20];
      const wma = computeWMA(points);
      const expected = (10 * 1 + 20 * 2) / (1 + 2);
      expect(wma).toBeCloseTo(expected, 2);
    });
  });

  describe("normalizeScore", () => {
    it("returns 0 if leagueMax is 0 or negative", () => {
      expect(normalizeScore(50, 0)).toBe(0);
      expect(normalizeScore(50, -1)).toBe(0);
    });

    it("scales value to 0-100", () => {
      expect(normalizeScore(50, 100)).toBe(50);
      expect(normalizeScore(100, 100)).toBe(100);
    });

    it("clamps to 100", () => {
      expect(normalizeScore(150, 100)).toBe(100);
    });

    it("clamps to 0", () => {
      expect(normalizeScore(-50, 100)).toBe(0);
    });
  });

  describe("computeAllPlayWinPercentage", () => {
    it("returns all zeros if no matchups", () => {
      const result = computeAllPlayWinPercentage([], new Map(), 1);
      expect(result.wins).toBe(0);
      expect(result.losses).toBe(0);
      expect(result.ties).toBe(0);
      expect(result.percentage).toBe(0);
    });

    it("computes all-play record correctly with direct opponent", () => {
      const teamScores: WeeklyTeamScore[] = [
        { week: 1, starterPoints: 100, wins: 0, losses: 0, ties: 0 },
      ];

      const allTeamScores = new Map<number, WeeklyTeamScore[]>([
        [
          1,
          [{ week: 1, starterPoints: 100, wins: 0, losses: 0, ties: 0 }],
        ],
        [
          2,
          [{ week: 1, starterPoints: 50, wins: 0, losses: 0, ties: 0 }],
        ],
      ]);

      const result = computeAllPlayWinPercentage(teamScores, allTeamScores, 1);
      expect(result.wins).toBeGreaterThan(0);
      expect(result.percentage).toBeGreaterThan(0);
    });
  });

  describe("computePowerScore", () => {
    it("computes correct weighted score", () => {
      const score = computePowerScore(100, 60);
      const expected = 0.7 * 100 + 0.3 * 60;
      expect(score).toBeCloseTo(expected, 2);
    });

    it("returns 0 if both inputs are 0", () => {
      expect(computePowerScore(0, 0)).toBe(0);
    });
  });

  describe("compareTeams", () => {
    it("sorts by all-play win % first", () => {
      const a: RankedTeam = {
        rosterId: 1,
        teamName: "Team A",
        owner: "Owner A",
        actualWins: 10,
        actualLosses: 2,
        actualTies: 0,
        pointsFor: 1000,
        powerScore: 50,
        rank: 1,
        allPlayWins: 8,
        allPlayLosses: 10,
        allPlayTies: 0,
        championship: false,
        runnerUp: false,
        lastPlace: false,
        weeklyProgression: [],
      };

      const b: RankedTeam = {
        ...a,
        rosterId: 2,
        allPlayWins: 10,
        allPlayLosses: 8,
      };

      expect(compareTeams(a, b)).toBeGreaterThan(0);
      expect(compareTeams(b, a)).toBeLessThan(0);
    });
  });

  describe("rankTeams", () => {
    it("ranks teams by power score", () => {
      const teams: RankedTeam[] = [
        {
          rosterId: 1,
          teamName: "Team A",
          owner: "Owner",
          actualWins: 0,
          actualLosses: 0,
          actualTies: 0,
          pointsFor: 0,
          powerScore: 50,
          rank: 0,
          allPlayWins: 0,
          allPlayLosses: 0,
          allPlayTies: 0,
          championship: false,
          runnerUp: false,
          lastPlace: false,
          weeklyProgression: [],
        },
        {
          rosterId: 2,
          teamName: "Team B",
          owner: "Owner",
          actualWins: 0,
          actualLosses: 0,
          actualTies: 0,
          pointsFor: 0,
          powerScore: 75,
          rank: 0,
          allPlayWins: 0,
          allPlayLosses: 0,
          allPlayTies: 0,
          championship: false,
          runnerUp: false,
          lastPlace: false,
          weeklyProgression: [],
        },
      ];

      const ranked = rankTeams(teams);
      expect(ranked[0].rank).toBe(1);
      expect(ranked[1].rank).toBe(2);
      expect(ranked[0].powerScore).toBe(75);
    });
  });

  describe("computeTrendDelta", () => {
    it("returns neutral for first week", () => {
      const result = computeTrendDelta(5, null);
      expect(result.symbol).toBe("—");
      expect(result.delta).toBe(0);
    });

    it("returns up trend when rank improves", () => {
      const result = computeTrendDelta(3, 5);
      expect(result.symbol).toBe("▲");
      expect(result.delta).toBe(2);
    });

    it("returns down trend when rank worsens", () => {
      const result = computeTrendDelta(5, 3);
      expect(result.symbol).toBe("▼");
      expect(result.delta).toBe(2);
    });

    it("returns neutral when rank stays same", () => {
      const result = computeTrendDelta(5, 5);
      expect(result.symbol).toBe("—");
      expect(result.delta).toBe(0);
    });
  });

  describe("seedForPlayoffs", () => {
    it("seeds teams by record and points for", () => {
      const teams: RankedTeam[] = [
        {
          rosterId: 1,
          teamName: "Team A",
          owner: "Owner",
          actualWins: 8,
          actualLosses: 4,
          actualTies: 0,
          pointsFor: 1200,
          powerScore: 50,
          rank: 0,
          allPlayWins: 0,
          allPlayLosses: 0,
          allPlayTies: 0,
          championship: false,
          runnerUp: false,
          lastPlace: false,
          weeklyProgression: [],
        },
        {
          rosterId: 2,
          teamName: "Team B",
          owner: "Owner",
          actualWins: 8,
          actualLosses: 4,
          actualTies: 0,
          pointsFor: 1300,
          powerScore: 50,
          rank: 0,
          allPlayWins: 0,
          allPlayLosses: 0,
          allPlayTies: 0,
          championship: false,
          runnerUp: false,
          lastPlace: false,
          weeklyProgression: [],
        },
      ];

      const seeded = seedForPlayoffs(teams, 2);
      expect(seeded[0].rank).toBe(1);
      expect(seeded[0].rosterId).toBe(2);
      expect(seeded[1].rank).toBe(2);
      expect(seeded[1].rosterId).toBe(1);
    });

    it("respects numSeeds limit", () => {
      const teams: RankedTeam[] = Array.from({ length: 10 }, (_, i) => ({
        rosterId: i,
        teamName: `Team ${i}`,
        owner: "Owner",
        actualWins: 10 - i,
        actualLosses: i,
        actualTies: 0,
        pointsFor: 1000,
        powerScore: 50,
        rank: 0,
        allPlayWins: 0,
        allPlayLosses: 0,
        allPlayTies: 0,
        championship: false,
        runnerUp: false,
        lastPlace: false,
        weeklyProgression: [],
      }));

      const seeded = seedForPlayoffs(teams, 4);
      expect(seeded).toHaveLength(4);
      expect(seeded[0].rank).toBe(1);
      expect(seeded[3].rank).toBe(4);
    });

    it("breaks record ties by Points For, then by team name", () => {
      const base = { actualWins: 8, actualLosses: 4, actualTies: 0 };
      const teams = [
        makeRankedTeam({ ...base, rosterId: 1, teamName: "Zebras", pointsFor: 1000 }),
        makeRankedTeam({ ...base, rosterId: 2, teamName: "Bears", pointsFor: 1000 }),
        makeRankedTeam({ ...base, rosterId: 3, teamName: "Mid", pointsFor: 1100 }),
      ];
      const seeded = seedForPlayoffs(teams, 3);
      expect(seeded.map((t) => t.rosterId)).toEqual([3, 2, 1]);
    });

    it("breaks equal wins by ties, handles 0 or too many seeds, and does not mutate input", () => {
      const teams = [
        makeRankedTeam({ rosterId: 1, actualWins: 8, actualTies: 0 }),
        makeRankedTeam({ rosterId: 2, actualWins: 8, actualTies: 1 }),
      ];
      const snapshot = teams.map((t) => t.rosterId);
      expect(seedForPlayoffs(teams, 2).map((t) => t.rosterId)).toEqual([2, 1]);
      expect(seedForPlayoffs(teams, 0)).toEqual([]);
      expect(seedForPlayoffs(teams, 10)).toHaveLength(2);
      expect(seedForPlayoffs([], 4)).toEqual([]);
      expect(teams.map((t) => t.rosterId)).toEqual(snapshot);
    });
  });

  describe("compareTeams tie-breaking", () => {
    const base = {
      allPlayWins: 10,
      allPlayLosses: 10,
      allPlayTies: 0,
      pointsFor: 1000,
      actualWins: 5,
      actualTies: 0,
      teamName: "Same",
    };

    it("falls through all-play %, Points For, wins, ties, then name", () => {
      const a = makeRankedTeam({ ...base, teamName: "Alpha" });
      expect(compareTeams(a, makeRankedTeam({ ...base, allPlayWins: 12 }))).toBeGreaterThan(0);
      expect(compareTeams(a, makeRankedTeam({ ...base, pointsFor: 900 }))).toBeLessThan(0);
      expect(compareTeams(a, makeRankedTeam({ ...base, actualWins: 6 }))).toBeGreaterThan(0);
      expect(compareTeams(a, makeRankedTeam({ ...base, actualTies: 1 }))).toBeGreaterThan(0);
      expect(compareTeams(a, makeRankedTeam({ ...base, teamName: "Beta" }))).toBeLessThan(0);
    });

    it("returns 0 for identical teams and never yields NaN with no all-play games", () => {
      const noGames = { ...base, allPlayWins: 0, allPlayLosses: 0, allPlayTies: 0 };
      const a = makeRankedTeam(noGames);
      const b = makeRankedTeam(noGames);
      expect(compareTeams(a, b)).toBe(0);
      expect(Number.isNaN(compareTeams(a, makeRankedTeam({ ...noGames, pointsFor: 5 })))).toBe(false);
    });
  });

  describe("rankTeams ties", () => {
    it("resolves exactly equal Power Scores deterministically with consecutive ranks", () => {
      const teams = [
        makeRankedTeam({ rosterId: 1, teamName: "Zed", powerScore: 100, pointsFor: 500 }),
        makeRankedTeam({ rosterId: 2, teamName: "Amy", powerScore: 100, pointsFor: 500 }),
        makeRankedTeam({ rosterId: 3, teamName: "Cat", powerScore: 100, pointsFor: 900 }),
      ];
      const ranked = rankTeams(teams);
      expect(ranked.map((t) => [t.rosterId, t.rank])).toEqual([
        [3, 1],
        [2, 2],
        [1, 3],
      ]);
      expect(teams.map((t) => t.rank)).toEqual([1, 1, 1]);
    });

    it("handles an empty list and all-zero scores without errors", () => {
      expect(rankTeams([])).toEqual([]);
      const zero = rankTeams([
        makeRankedTeam({ rosterId: 1, teamName: "B", powerScore: 0, pointsFor: 0 }),
        makeRankedTeam({ rosterId: 2, teamName: "A", powerScore: 0, pointsFor: 0 }),
      ]);
      expect(zero.map((t) => t.teamName)).toEqual(["A", "B"]);
    });
  });

  describe("computeWMA extra cases", () => {
    it("returns the value itself for a single week and weights recent weeks more", () => {
      expect(computeWMA([42])).toBe(42);
      expect(computeWMA([0, 100])).toBeGreaterThan(50);
      expect(computeWMA([0, 0, 0])).toBe(0);
    });
  });

  describe("computeTrendDelta extra cases", () => {
    it("treats an undefined previous rank as no trend", () => {
      expect(computeTrendDelta(3, undefined as unknown as null)).toEqual({
        symbol: "—",
        delta: 0,
      });
    });
  });

  describe("deriveRecords edge cases", () => {
    it("never returns negative losses or all-play values and ignores NaN inputs", () => {
      const records = deriveRecords([
        { rosterId: 1, actualWins: Number.NaN, expectedWins: Number.NaN },
        { rosterId: 2, actualWins: 2, expectedWins: 99 },
      ]);
      const first = records.get(1);
      const second = records.get(2);
      expect(first?.actualLosses).toBeGreaterThanOrEqual(0);
      expect(first?.allPlayWins).toBe(0);
      expect(second?.allPlayLosses).toBeGreaterThanOrEqual(0);
      expect((second?.allPlayWins ?? 0) + (second?.allPlayLosses ?? 0)).toBe(
        (first?.allPlayWins ?? 0) + (first?.allPlayLosses ?? 0),
      );
    });

    it("counts a tied week as a half win when working out losses", () => {
      // 2 teams, 1 week, tie: each has 0.5 wins -> weeks played = 1
      const records = deriveRecords([
        { rosterId: 1, actualWins: 0.5, expectedWins: 0.5 },
        { rosterId: 2, actualWins: 0.5, expectedWins: 0.5 },
      ]);
      expect(records.get(1)?.actualLosses).toBe(0.5);
    });
  });

  describe("computeRankProgression", () => {
    const meta = new Map([
      [1, { teamName: "Leaders", owner: "a", championship: false, runnerUp: false, lastPlace: false }],
      [2, { teamName: "Chasers", owner: "b", championship: false, runnerUp: false, lastPlace: false }],
    ]);

    it("returns an empty list when no weeks are completed", () => {
      expect(computeRankProgression([1, 2], new Map(), meta)).toEqual([]);
      expect(
        computeRankProgression([1, 2], new Map([[1, []], [2, []]]), meta),
      ).toEqual([]);
    });

    it("returns one ordered entry per completed week with every team ranked", () => {
      const scores = new Map<number, WeeklyTeamScore[]>([
        [1, [
          { week: 2, starterPoints: 100, wins: 0, losses: 0, ties: 0 },
          { week: 1, starterPoints: 100, wins: 0, losses: 0, ties: 0 },
        ]],
        [2, [
          { week: 1, starterPoints: 50, wins: 0, losses: 0, ties: 0 },
          { week: 2, starterPoints: 50, wins: 0, losses: 0, ties: 0 },
        ]],
      ]);
      const progression = computeRankProgression([1, 2], scores, meta);
      expect(progression.map((p) => p.week)).toEqual([1, 2]);
      progression.forEach((p) => {
        expect(p.teams).toHaveLength(2);
        expect(p.teams.find((t) => t.rosterId === 1)?.rank).toBe(1);
        expect(p.teams.find((t) => t.rosterId === 2)?.rank).toBe(2);
      });
    });

    it("keeps working when all scores are zero and a team has no scores", () => {
      const scores = new Map<number, WeeklyTeamScore[]>([
        [1, [{ week: 1, starterPoints: 0, wins: 0, losses: 0, ties: 0 }]],
      ]);
      const [week1] = computeRankProgression([1, 2], scores, meta);
      expect(week1.teams.map((t) => t.rank).sort()).toEqual([1, 2]);
    });

    it("ranks by points plus 5 per win, applying badge bonuses only in the final week", () => {
      const champMeta = new Map([
        [1, { teamName: "Leaders", owner: "a", championship: false, runnerUp: false, lastPlace: false }],
        [2, { teamName: "Chasers", owner: "b", championship: true, runnerUp: false, lastPlace: false }],
      ]);
      const scores = new Map<number, WeeklyTeamScore[]>([
        [1, [
          { week: 1, starterPoints: 100, wins: 1, losses: 0, ties: 0 },
          { week: 2, starterPoints: 80, wins: 0, losses: 0, ties: 1 },
        ]],
        [2, [
          { week: 1, starterPoints: 90, wins: 0, losses: 1, ties: 0 },
          { week: 2, starterPoints: 80, wins: 0, losses: 0, ties: 1 },
        ]],
      ]);
      const [week1, week2] = computeRankProgression([1, 2], scores, champMeta);
      // Week 1 has no badges: team 1 = 100 + 5 = 105, team 2 = 90.
      expect(week1.teams.find((t) => t.rosterId === 1)?.rank).toBe(1);
      expect(week1.teams.find((t) => t.rosterId === 2)?.rank).toBe(2);
      // Final week: team 1 = 180 + 5 = 185, team 2 = 170 + 50 (championship) = 220.
      expect(week2.teams.find((t) => t.rosterId === 2)?.rank).toBe(1);
      expect(week2.teams.find((t) => t.rosterId === 1)?.rank).toBe(2);
    });
  });
});
