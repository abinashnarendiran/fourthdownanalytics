import { createRequire } from "node:module";
import { test } from "vitest";

const require = createRequire(import.meta.url);
const assert = require("node:assert/strict");
const { computePowerRankings } = require("../services/analytics/powerRankings");

test("Power Rankings apply the exact points and win weights and rank trends", () => {
  const result = computePowerRankings(
    [
      { rosterId: 1, owner: { display_name: "one" } },
      { rosterId: 2, owner: { display_name: "two" } },
    ],
    [
      { display_name: "one", username: "manager-one" },
      { display_name: "two", username: "manager-two" },
    ],
    {
      1: [
        { rosterId: 1, points: 100, opponent_points: 90 },
        { rosterId: 2, points: 90, opponent_points: 100 },
      ],
    },
    { playoffWeekStart: 2, playoffTeams: 0, playoffRoundType: 0 },
    [],
    [],
    1,
    [
      { rosterId: 1, rank: 2 },
      { rosterId: 2, rank: 1 },
    ],
  );

  assert.equal(result.error, null);
  assert.deepEqual(
    result.data.map(({ rosterId, totalPoints, wins, powerScore, rank }) => ({
      rosterId,
      totalPoints,
      wins,
      powerScore,
      rank,
    })),
    [
      { rosterId: 1, totalPoints: 100, wins: 1, powerScore: 105, rank: 1 },
      { rosterId: 2, totalPoints: 90, wins: 0, powerScore: 90, rank: 2 },
    ],
  );
  assert.deepEqual(
    result.data.map(({ trend, rankChange }) => ({ trend, rankChange })),
    [
      { trend: "▲", rankChange: 1 },
      { trend: "▼", rankChange: -1 },
    ],
  );
});

test("Power Rankings do not award wins for tied scores", () => {
  const result = computePowerRankings(
    [{ rosterId: 1 }, { rosterId: 2 }],
    [],
    {
      1: [
        { rosterId: 1, points: 100, opponent_points: 100 },
        { rosterId: 2, points: 100, opponent_points: 100 },
      ],
    },
    { playoffWeekStart: 2, playoffTeams: 0, playoffRoundType: 0 },
    [],
    [],
    1,
  );

  assert.equal(result.error, null);
  assert.deepEqual(
    result.data.map(({ wins, powerScore }) => ({ wins, powerScore })),
    [
      { wins: 0, powerScore: 100 },
      { wins: 0, powerScore: 100 },
    ],
  );
});

test("Power Rankings record per-week starter points and results, skipping unplayed matchups", () => {
  const result = computePowerRankings(
    [{ rosterId: 1 }, { rosterId: 2 }],
    [],
    {
      1: [
        { rosterId: 1, points: 100, opponent_points: 90 },
        { rosterId: 2, points: 90, opponent_points: 100 },
      ],
      2: [
        { rosterId: 1, points: 80, opponent_points: 80 },
        { rosterId: 2, points: 80, opponent_points: 80 },
      ],
      3: [
        { rosterId: 1, points: 0, opponent_points: 0 },
        { rosterId: 2, points: 0, opponent_points: 0 },
      ],
    },
    { playoffWeekStart: 4, playoffTeams: 0, playoffRoundType: 0 },
    [],
    [],
    3,
  );

  assert.equal(result.error, null);
  const byId = Object.fromEntries(result.data.map((t) => [t.rosterId, t]));
  assert.deepEqual(byId[1].weeklyScores, [
    { week: 1, starterPoints: 100, wins: 1, losses: 0, ties: 0 },
    { week: 2, starterPoints: 80, wins: 0, losses: 0, ties: 1 },
  ]);
  assert.deepEqual(byId[2].weeklyScores, [
    { week: 1, starterPoints: 90, wins: 0, losses: 1, ties: 0 },
    { week: 2, starterPoints: 80, wins: 0, losses: 0, ties: 1 },
  ]);
});

test("Power Rankings return an empty result for an empty league", () => {
  const result = computePowerRankings(
    [],
    [],
    {},
    { playoffWeekStart: 2, playoffTeams: 0, playoffRoundType: 0 },
  );

  assert.equal(result.error, null);
  assert.deepEqual(result.data, []);
});

test("Power Rankings apply championship, runner-up, and last-place modifiers", () => {
  const result = computePowerRankings(
    [{ rosterId: 1 }, { rosterId: 2 }, { rosterId: 3 }, { rosterId: 4 }],
    [],
    {},
    { playoffWeekStart: 2, playoffTeams: 0, playoffRoundType: 0 },
    [
      { r: 1, w: 3, l: 4 },
      { r: 2, w: 1, l: 2 },
    ],
    [
      { r: 1, w: 1, l: 2 },
      { r: 2, w: 3, l: 4 },
    ],
  );

  assert.equal(result.error, null);
  assert.deepEqual(
    result.data.map(
      ({ rosterId, powerScore, championship, runnerUp, lastPlace }) => ({
        rosterId,
        powerScore,
        championship,
        runnerUp,
        lastPlace,
      }),
    ),
    [
      {
        rosterId: 1,
        powerScore: 50,
        championship: true,
        runnerUp: false,
        lastPlace: false,
      },
      {
        rosterId: 2,
        powerScore: 20,
        championship: false,
        runnerUp: true,
        lastPlace: false,
      },
      {
        rosterId: 3,
        powerScore: 0,
        championship: false,
        runnerUp: false,
        lastPlace: false,
      },
      {
        rosterId: 4,
        powerScore: -30,
        championship: false,
        runnerUp: false,
        lastPlace: true,
      },
    ],
  );
});

const SINGLE_REGULAR_WEEK = {
  playoffWeekStart: 2,
  playoffTeams: 0,
  playoffRoundType: 0,
};

const summarize = (data) =>
  data.map(({ rosterId, totalPoints, wins, powerScore, rank }) => ({
    rosterId,
    totalPoints,
    wins,
    powerScore,
    rank,
  }));

test("Power Rankings accumulate points and wins across weeks and round totals to two decimals", () => {
  const result = computePowerRankings(
    [{ rosterId: 1 }, { rosterId: 2 }],
    [],
    {
      1: [
        { rosterId: 1, points: 100.12, opponent_points: 90 },
        { rosterId: 2, points: 90, opponent_points: 100.12 },
      ],
      2: [
        { rosterId: 1, points: 80.2, opponent_points: 95 },
        { rosterId: 2, points: 95, opponent_points: 80.2 },
      ],
    },
    { playoffWeekStart: 3, playoffTeams: 0, playoffRoundType: 0 },
    [],
    [],
  );

  assert.equal(result.error, null);
  assert.deepEqual(summarize(result.data), [
    { rosterId: 2, totalPoints: 185, wins: 1, powerScore: 190, rank: 1 },
    { rosterId: 1, totalPoints: 180.32, wins: 1, powerScore: 185.32, rank: 2 },
  ]);
});

test("Power Rankings ignore weeks after the regular season for a completed league", () => {
  const result = computePowerRankings(
    [{ rosterId: 1 }, { rosterId: 2 }],
    [],
    {
      1: [
        { rosterId: 1, points: 100, opponent_points: 90 },
        { rosterId: 2, points: 90, opponent_points: 100 },
      ],
      2: [
        { rosterId: 1, points: 500, opponent_points: 0 },
        { rosterId: 2, points: 0, opponent_points: 500 },
      ],
    },
    SINGLE_REGULAR_WEEK,
    [],
    [],
  );

  assert.deepEqual(
    summarize(result.data).map(({ rosterId, totalPoints }) => ({
      rosterId,
      totalPoints,
    })),
    [
      { rosterId: 1, totalPoints: 100 },
      { rosterId: 2, totalPoints: 90 },
    ],
  );
});

test("Power Rankings only count weeks up to the current week while in season", () => {
  const result = computePowerRankings(
    [{ rosterId: 1 }, { rosterId: 2 }],
    [],
    {
      1: [
        { rosterId: 1, points: 100, opponent_points: 90 },
        { rosterId: 2, points: 90, opponent_points: 100 },
      ],
      2: [
        { rosterId: 1, points: 10, opponent_points: 200 },
        { rosterId: 2, points: 200, opponent_points: 10 },
      ],
    },
    { playoffWeekStart: 15, playoffTeams: 0, playoffRoundType: 0 },
    [],
    [],
    1,
  );

  assert.deepEqual(
    summarize(result.data).map(({ rosterId, totalPoints, wins }) => ({
      rosterId,
      totalPoints,
      wins,
    })),
    [
      { rosterId: 1, totalPoints: 100, wins: 1 },
      { rosterId: 2, totalPoints: 90, wins: 0 },
    ],
  );
});

test("Power Rankings ignore matchups for rosters that are not in the league", () => {
  const result = computePowerRankings(
    [{ rosterId: 1 }],
    [],
    {
      1: [
        { rosterId: 1, points: 50, opponent_points: 40 },
        { rosterId: 99, points: 999, opponent_points: 0 },
      ],
    },
    SINGLE_REGULAR_WEEK,
    [],
    [],
  );

  assert.equal(result.error, null);
  assert.deepEqual(summarize(result.data), [
    { rosterId: 1, totalPoints: 50, wins: 1, powerScore: 55, rank: 1 },
  ]);
});

test("Power Rankings treat missing points as zero and never produce NaN", () => {
  const result = computePowerRankings(
    [{ rosterId: 1 }, { rosterId: 2 }, { rosterId: 3 }],
    [],
    {
      1: [
        { rosterId: 1, points: 0, opponent_points: 0 },
        { rosterId: 2, opponent_points: 10 },
        { rosterId: 3, points: null, opponent_points: undefined },
      ],
    },
    SINGLE_REGULAR_WEEK,
    [],
    [],
  );

  assert.equal(result.error, null);
  result.data.forEach((team) => {
    assert.equal(team.totalPoints, 0);
    assert.equal(team.wins, 0);
    assert.equal(team.powerScore, 0);
    assert.ok(Number.isFinite(team.powerScore));
  });
  assert.deepEqual(
    result.data.map((t) => t.rank),
    [1, 2, 3],
  );
});

test("Power Rankings handle a team with no weekly matchups", () => {
  const result = computePowerRankings(
    [{ rosterId: 1 }, { rosterId: 2 }],
    [],
    { 1: [{ rosterId: 1, points: 70, opponent_points: 60 }] },
    SINGLE_REGULAR_WEEK,
    [],
    [],
  );

  assert.deepEqual(summarize(result.data), [
    { rosterId: 1, totalPoints: 70, wins: 1, powerScore: 75, rank: 1 },
    { rosterId: 2, totalPoints: 0, wins: 0, powerScore: 0, rank: 2 },
  ]);
});

test("Power Rankings rank by power score, not by points alone", () => {
  const result = computePowerRankings(
    [{ rosterId: 1 }, { rosterId: 2 }],
    [],
    {
      1: [
        { rosterId: 1, points: 100, opponent_points: 101 },
        { rosterId: 2, points: 101, opponent_points: 100 },
      ],
      2: [
        { rosterId: 1, points: 100, opponent_points: 101 },
        { rosterId: 2, points: 101, opponent_points: 100 },
      ],
    },
    { playoffWeekStart: 3, playoffTeams: 0, playoffRoundType: 0 },
    [],
    [],
  );

  assert.equal(result.data[0].rosterId, 2);
  assert.equal(result.data[0].powerScore, 202 + 10);
  assert.equal(result.data[1].powerScore, 200);
});

test("Power Rankings do not award bracket badges before the regular season ends", () => {
  const result = computePowerRankings(
    [{ rosterId: 1 }, { rosterId: 2 }, { rosterId: 3 }, { rosterId: 4 }],
    [],
    {},
    { playoffWeekStart: 15, playoffTeams: 0, playoffRoundType: 0 },
    [{ r: 1, w: 1, l: 2 }],
    [{ r: 1, w: 3, l: 4 }],
    5,
  );

  assert.equal(result.error, null);
  result.data.forEach((team) => {
    assert.equal(team.championship, false);
    assert.equal(team.runnerUp, false);
    assert.equal(team.lastPlace, false);
    assert.equal(team.powerScore, 0);
  });
});

test("Power Rankings award bracket badges once the current week passes the regular season", () => {
  const result = computePowerRankings(
    [{ rosterId: 1 }, { rosterId: 2 }, { rosterId: 3 }, { rosterId: 4 }],
    [],
    {},
    SINGLE_REGULAR_WEEK,
    [{ r: 1, w: 1, l: 2 }],
    [{ r: 1, w: 3, l: 4 }],
    2,
  );

  const byId = Object.fromEntries(result.data.map((t) => [t.rosterId, t]));
  assert.equal(byId[1].championship, true);
  assert.equal(byId[2].runnerUp, true);
  assert.equal(byId[4].lastPlace, true);
});

test("Power Rankings use the highest bracket round as the final", () => {
  const result = computePowerRankings(
    [{ rosterId: 1 }, { rosterId: 2 }, { rosterId: 3 }],
    [],
    {},
    SINGLE_REGULAR_WEEK,
    [
      { r: 1, w: 3, l: 2 },
      { r: 2, w: 1, l: 3 },
    ],
    [],
  );

  const byId = Object.fromEntries(result.data.map((t) => [t.rosterId, t]));
  assert.equal(byId[1].championship, true);
  assert.equal(byId[3].runnerUp, true);
  assert.equal(byId[2].runnerUp, false);
});

test("Power Rankings report no trend for a completed season or without prior rankings", () => {
  const matchups = {
    1: [
      { rosterId: 1, points: 100, opponent_points: 90 },
      { rosterId: 2, points: 90, opponent_points: 100 },
    ],
  };
  const rosters = [{ rosterId: 1 }, { rosterId: 2 }];

  const complete = computePowerRankings(
    rosters,
    [],
    matchups,
    SINGLE_REGULAR_WEEK,
    [],
    [],
    null,
    [
      { rosterId: 1, rank: 2 },
      { rosterId: 2, rank: 1 },
    ],
  );
  const noPrevious = computePowerRankings(
    rosters,
    [],
    matchups,
    SINGLE_REGULAR_WEEK,
    [],
    [],
    1,
  );

  [complete, noPrevious].forEach((result) => {
    result.data.forEach(({ trend, rankChange }) => {
      assert.equal(trend, "—");
      assert.equal(rankChange, 0);
    });
  });
});

test("Power Rankings show a neutral trend for unchanged and newly ranked teams", () => {
  const result = computePowerRankings(
    [{ rosterId: 1 }, { rosterId: 2 }],
    [],
    {
      1: [
        { rosterId: 1, points: 100, opponent_points: 90 },
        { rosterId: 2, points: 90, opponent_points: 100 },
      ],
    },
    SINGLE_REGULAR_WEEK,
    [],
    [],
    1,
    [{ rosterId: 1, rank: 1 }],
  );

  assert.deepEqual(
    result.data.map(({ rosterId, trend, rankChange }) => ({
      rosterId,
      trend,
      rankChange,
    })),
    [
      { rosterId: 1, trend: "—", rankChange: 0 },
      { rosterId: 2, trend: "—", rankChange: 0 },
    ],
  );
});

test("Power Rankings break equal scores consistently before calculating trends", () => {
  const rosters = [
    {
      rosterId: 1,
      owner: { display_name: "zebra-owner" },
      metadata: { team_name: "Zebras" },
    },
    {
      rosterId: 2,
      owner: { display_name: "amy-owner" },
      metadata: { team_name: "Amy" },
    },
  ];
  const users = [
    { display_name: "zebra-owner", metadata: { team_name: "Zebras" } },
    { display_name: "amy-owner", metadata: { team_name: "Amy" } },
  ];

  const result = computePowerRankings(
    rosters,
    users,
    {
      1: [
        { rosterId: 1, points: 90, opponent_points: 80 },
        { rosterId: 2, points: 95, opponent_points: 100 },
      ],
    },
    SINGLE_REGULAR_WEEK,
    [],
    [],
    1,
    [
      { rosterId: 1, rank: 1 },
      { rosterId: 2, rank: 2 },
    ],
  );

  assert.equal(result.error, null);
  assert.deepEqual(
    result.data.map(({ rosterId, powerScore, rank, trend, rankChange }) => ({
      rosterId,
      powerScore,
      rank,
      trend,
      rankChange,
    })),
    [
      {
        rosterId: 2,
        powerScore: 95,
        rank: 1,
        trend: "▲",
        rankChange: 1,
      },
      {
        rosterId: 1,
        powerScore: 95,
        rank: 2,
        trend: "▼",
        rankChange: -1,
      },
    ],
  );
});

test("Power Rankings return a failure result instead of throwing on bad input", () => {
  const result = computePowerRankings(null, [], {}, SINGLE_REGULAR_WEEK);

  assert.notEqual(result.error, null);
  assert.equal(result.data ?? null, null);
});
