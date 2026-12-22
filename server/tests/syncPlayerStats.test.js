import { createRequire } from "node:module";
import { test } from "vitest";

const require = createRequire(import.meta.url);

const assert = require("node:assert/strict");
const {
  Jobs,
  Players,
  PlayerWeekStats,
  PlayerWeekProjections,
} = require("../models");
const sleeperService = require("../services/sleeper");
const {
  runScheduledPlayerStatsSync,
  syncPlayerWeekStats,
} = require("../cronjobs/syncPlayerStats");

test("incomplete historical backfill retries without blocking the daily sync", async () => {
  const originalModelMethods = {
    findPlayers: Players.findAll,
    findStats: PlayerWeekStats.findAll,
    findProjections: PlayerWeekProjections.findAll,
    findJob: Jobs.findOne,
    upsertJob: Jobs.upsert,
    bulkStats: PlayerWeekStats.bulkCreate,
    bulkProjections: PlayerWeekProjections.bulkCreate,
  };
  const originalSleeperMethods = {
    getNFLState: sleeperService.getNFLState,
    getActualStats: sleeperService.getSleeperPlayerRegularSeasonStats,
    getProjectedStats:
      sleeperService.getSleeperPlayerProjectedRegularSeasonStats,
  };
  let actualStatsRequests = 0;
  const jobUpdates = [];
  Players.findAll = async () => [
    { playerId: "player-1", sleeperPlayerId: "sleeper-player-1" },
  ];
  Jobs.findOne = async () => null;
  Jobs.upsert = async (values) => {
    jobUpdates.push(values);
  };
  PlayerWeekStats.findAll = async () => [];
  PlayerWeekProjections.findAll = async () => [];
  PlayerWeekStats.bulkCreate = async () => {};
  PlayerWeekProjections.bulkCreate = async () => {};
  sleeperService.getNFLState = async () => ({
    data: { season: "2025", week: 1, season_type: "regular" },
    error: null,
  });
  sleeperService.getSleeperPlayerRegularSeasonStats = async () => {
    actualStatsRequests += 1;
    if (actualStatsRequests <= 2) {
      return {
        data: null,
        error: {
          code: "SLEEPER_STATS_REQUEST_FAILED",
          message: "Temporary player stats failure",
          status: 502,
        },
      };
    }

    return {
      data: { 1: { week: 1, stats: { points: 10 } } },
      error: null,
    };
  };
  sleeperService.getSleeperPlayerProjectedRegularSeasonStats = async () => ({
    data: null,
    error: null,
  });
  try {
    await runScheduledPlayerStatsSync();

    assert.equal(actualStatsRequests, 3);
    assert.equal(jobUpdates.length, 1);
    assert.deepEqual(jobUpdates[0], {
      name: "historicalStatsBackfill",
      done: false,
      completedAt: null,
    });
  } finally {
    Players.findAll = originalModelMethods.findPlayers;
    PlayerWeekStats.findAll = originalModelMethods.findStats;
    PlayerWeekProjections.findAll = originalModelMethods.findProjections;
    Jobs.findOne = originalModelMethods.findJob;
    Jobs.upsert = originalModelMethods.upsertJob;
    PlayerWeekStats.bulkCreate = originalModelMethods.bulkStats;
    PlayerWeekProjections.bulkCreate = originalModelMethods.bulkProjections;
    Object.assign(sleeperService, {
      getNFLState: originalSleeperMethods.getNFLState,
      getSleeperPlayerRegularSeasonStats: originalSleeperMethods.getActualStats,
      getSleeperPlayerProjectedRegularSeasonStats:
        originalSleeperMethods.getProjectedStats,
    });
  }
});

test("live-shaped Sleeper payloads use object keys for missing week fields", async () => {
  const originals = {
    findPlayers: Players.findAll,
    findStats: PlayerWeekStats.findAll,
    findProjections: PlayerWeekProjections.findAll,
    bulkStats: PlayerWeekStats.bulkCreate,
    bulkProjections: PlayerWeekProjections.bulkCreate,
    getNFLState: sleeperService.getNFLState,
    getActualStats: sleeperService.getSleeperPlayerRegularSeasonStats,
    getProjectedStats:
      sleeperService.getSleeperPlayerProjectedRegularSeasonStats,
  };
  const statRows = [];
  const projectionRows = [];

  Players.findAll = async () => [
    { playerId: "player-1", sleeperPlayerId: "4046" },
  ];
  PlayerWeekStats.findAll = async () => [];
  PlayerWeekProjections.findAll = async () => [];
  PlayerWeekStats.bulkCreate = async (rows) => {
    statRows.push(...rows);
  };
  PlayerWeekProjections.bulkCreate = async (rows) => {
    projectionRows.push(...rows);
  };
  sleeperService.getNFLState = async () => ({
    data: { season: "2026", week: 16, season_type: "regular" },
    error: null,
  });
  sleeperService.getSleeperPlayerRegularSeasonStats = async () => ({
    data: {
      1: { status: null, date: "2026-09-14", stats: { points: 18 } },
      17: { status: null, stats: { points: 999 } },
    },
    error: null,
  });
  sleeperService.getSleeperPlayerProjectedRegularSeasonStats = async () => ({
    data: {
      16: { status: null, stats: { points: 20 } },
      18: { status: null, stats: { points: 999 } },
    },
    error: null,
  });

  try {
    const result = await syncPlayerWeekStats([2026]);
    assert.equal(result.error, null);
    assert.deepEqual(
      statRows.map((row) => row.week),
      [1],
    );
    assert.deepEqual(
      projectionRows.map((row) => row.week),
      [16],
    );
  } finally {
    Players.findAll = originals.findPlayers;
    PlayerWeekStats.findAll = originals.findStats;
    PlayerWeekProjections.findAll = originals.findProjections;
    PlayerWeekStats.bulkCreate = originals.bulkStats;
    PlayerWeekProjections.bulkCreate = originals.bulkProjections;
    sleeperService.getNFLState = originals.getNFLState;
    sleeperService.getSleeperPlayerRegularSeasonStats =
      originals.getActualStats;
    sleeperService.getSleeperPlayerProjectedRegularSeasonStats =
      originals.getProjectedStats;
  }
});

test("normalized unchanged stats and projections are not bulk-written", async () => {
  const originals = {
    findPlayers: Players.findAll,
    findStats: PlayerWeekStats.findAll,
    findProjections: PlayerWeekProjections.findAll,
    bulkStats: PlayerWeekStats.bulkCreate,
    bulkProjections: PlayerWeekProjections.bulkCreate,
    getNFLState: sleeperService.getNFLState,
    getActualStats: sleeperService.getSleeperPlayerRegularSeasonStats,
    getProjectedStats:
      sleeperService.getSleeperPlayerProjectedRegularSeasonStats,
  };
  let statWrites = 0;
  let projectionWrites = 0;

  Players.findAll = async () => [
    { playerId: "player-1", sleeperPlayerId: "sleeper-player-1" },
  ];
  PlayerWeekStats.findAll = async () => [
    {
      id: "stat-1",
      playerId: "player-1",
      season: 2025,
      week: 1,
      stats: { points: 10 },
      source: "sleeper",
    },
  ];
  PlayerWeekProjections.findAll = async () => [
    {
      id: "projection-1",
      playerId: "player-1",
      season: 2025,
      week: 1,
      projections: { points: "10" },
      source: "sleeper",
    },
  ];
  PlayerWeekStats.bulkCreate = async () => {
    statWrites += 1;
  };
  PlayerWeekProjections.bulkCreate = async () => {
    projectionWrites += 1;
  };
  sleeperService.getNFLState = async () => ({
    data: { season: "2025", week: 1, season_type: "regular" },
    error: null,
  });
  sleeperService.getSleeperPlayerRegularSeasonStats = async () => ({
    data: { 1: { week: "1", stats: { points: "10" } } },
    error: null,
  });
  sleeperService.getSleeperPlayerProjectedRegularSeasonStats = async () => ({
    data: { 1: { week: 1, stats: { points: 10 } } },
    error: null,
  });

  try {
    const result = await syncPlayerWeekStats([2025]);
    assert.equal(result.error, null);
    assert.equal(result.data.changedStatWeekCount, 0);
    assert.equal(result.data.changedProjectionWeekCount, 0);
    assert.equal(statWrites, 0);
    assert.equal(projectionWrites, 0);
  } finally {
    Players.findAll = originals.findPlayers;
    PlayerWeekStats.findAll = originals.findStats;
    PlayerWeekProjections.findAll = originals.findProjections;
    PlayerWeekStats.bulkCreate = originals.bulkStats;
    PlayerWeekProjections.bulkCreate = originals.bulkProjections;
    sleeperService.getNFLState = originals.getNFLState;
    sleeperService.getSleeperPlayerRegularSeasonStats =
      originals.getActualStats;
    sleeperService.getSleeperPlayerProjectedRegularSeasonStats =
      originals.getProjectedStats;
  }
});

test("complete historical coverage skips both Sleeper endpoints", async () => {
  const originals = {
    findPlayers: Players.findAll,
    findStats: PlayerWeekStats.findAll,
    findProjections: PlayerWeekProjections.findAll,
    bulkStats: PlayerWeekStats.bulkCreate,
    bulkProjections: PlayerWeekProjections.bulkCreate,
    getNFLState: sleeperService.getNFLState,
    getActualStats: sleeperService.getSleeperPlayerRegularSeasonStats,
    getProjectedStats:
      sleeperService.getSleeperPlayerProjectedRegularSeasonStats,
  };
  let sleeperCalls = 0;

  Players.findAll = async () => [
    { playerId: "player-1", sleeperPlayerId: "sleeper-player-1" },
  ];
  PlayerWeekStats.findAll = async () =>
    Array.from({ length: 17 }, (_, index) => ({
      playerId: "player-1",
      week: index + 1,
    }));
  PlayerWeekProjections.findAll = async () =>
    Array.from({ length: 17 }, (_, index) => ({
      playerId: "player-1",
      week: index + 1,
    }));
  sleeperService.getNFLState = async () => ({
    data: { season: "2025", week: 1, season_type: "regular" },
    error: null,
  });
  sleeperService.getSleeperPlayerRegularSeasonStats = async () => {
    sleeperCalls += 1;
    return { data: {}, error: null };
  };
  sleeperService.getSleeperPlayerProjectedRegularSeasonStats = async () => {
    sleeperCalls += 1;
    return { data: {}, error: null };
  };

  try {
    const result = await syncPlayerWeekStats([2024]);
    assert.equal(result.error, null);
    assert.equal(result.data.skippedPlayerSeasonCount, 1);
    assert.equal(result.data.fetchedPlayerSeasonCount, 0);
    assert.equal(sleeperCalls, 0);
  } finally {
    Players.findAll = originals.findPlayers;
    PlayerWeekStats.findAll = originals.findStats;
    PlayerWeekProjections.findAll = originals.findProjections;
    sleeperService.getNFLState = originals.getNFLState;
    sleeperService.getSleeperPlayerRegularSeasonStats =
      originals.getActualStats;
    sleeperService.getSleeperPlayerProjectedRegularSeasonStats =
      originals.getProjectedStats;
  }
});

test("projection writes stop at currentWeek and bulk writes use 500-row chunks", async () => {
  const originals = {
    findPlayers: Players.findAll,
    findStats: PlayerWeekStats.findAll,
    findProjections: PlayerWeekProjections.findAll,
    bulkStats: PlayerWeekStats.bulkCreate,
    bulkProjections: PlayerWeekProjections.bulkCreate,
    getNFLState: sleeperService.getNFLState,
    getActualStats: sleeperService.getSleeperPlayerRegularSeasonStats,
    getProjectedStats:
      sleeperService.getSleeperPlayerProjectedRegularSeasonStats,
  };
  const projectionChunkSizes = [];
  const statChunkSizes = [];
  const bulkOptions = [];

  Players.findAll = async () =>
    Array.from({ length: 501 }, (_, index) => ({
      playerId: `player-${index + 1}`,
      sleeperPlayerId: `sleeper-player-${index + 1}`,
    }));
  PlayerWeekStats.findAll = async () => [];
  PlayerWeekProjections.findAll = async () => [];
  PlayerWeekStats.bulkCreate = async () => {};
  PlayerWeekProjections.bulkCreate = async () => {};
  PlayerWeekStats.bulkCreate = async (rows, options) => {
    statChunkSizes.push(rows.length);
    bulkOptions.push(options.updateOnDuplicate);
  };
  PlayerWeekProjections.bulkCreate = async (rows, options) => {
    projectionChunkSizes.push(rows.length);
    bulkOptions.push(options.updateOnDuplicate);
  };
  sleeperService.getNFLState = async () => ({
    data: { season: "2025", week: 1, season_type: "regular" },
    error: null,
  });
  sleeperService.getSleeperPlayerRegularSeasonStats = async () => ({
    data: {
      1: { week: 1, stats: { points: 10 } },
      2: { week: 2, stats: { points: 20 } },
    },
    error: null,
  });
  sleeperService.getSleeperPlayerProjectedRegularSeasonStats = async () => ({
    data: {
      1: { week: 1, stats: { points: 9 } },
      2: { week: 2, stats: { points: 10 } },
      3: { week: 3, stats: { points: 11 } },
    },
    error: null,
  });

  try {
    const result = await syncPlayerWeekStats([2025]);
    assert.equal(result.error, null);
    assert.deepEqual(statChunkSizes, [500, 1]);
    assert.deepEqual(projectionChunkSizes, [500, 1]);
    assert(
      bulkOptions.every((fields) =>
        fields.every((field) => field === "stats" || field === "projections"),
      ),
    );
  } finally {
    Players.findAll = originals.findPlayers;
    PlayerWeekStats.findAll = originals.findStats;
    PlayerWeekProjections.findAll = originals.findProjections;
    PlayerWeekStats.bulkCreate = originals.bulkStats;
    PlayerWeekProjections.bulkCreate = originals.bulkProjections;
    PlayerWeekStats.bulkCreate = originals.bulkStats;
    PlayerWeekProjections.bulkCreate = originals.bulkProjections;
    sleeperService.getNFLState = originals.getNFLState;
    sleeperService.getSleeperPlayerRegularSeasonStats =
      originals.getActualStats;
    sleeperService.getSleeperPlayerProjectedRegularSeasonStats =
      originals.getProjectedStats;
  }
});

test("malformed seasons and weeks are rejected or skipped strictly", async () => {
  const originals = {
    findPlayers: Players.findAll,
    findStats: PlayerWeekStats.findAll,
    findProjections: PlayerWeekProjections.findAll,
    bulkStats: PlayerWeekStats.bulkCreate,
    bulkProjections: PlayerWeekProjections.bulkCreate,
    getNFLState: sleeperService.getNFLState,
    getActualStats: sleeperService.getSleeperPlayerRegularSeasonStats,
    getProjectedStats:
      sleeperService.getSleeperPlayerProjectedRegularSeasonStats,
  };
  Players.findAll = async () => [
    { playerId: "player-1", sleeperPlayerId: " 4046 " },
  ];
  PlayerWeekStats.findAll = async () => [];
  PlayerWeekProjections.findAll = async () => [];
  PlayerWeekStats.bulkCreate = async () => {};
  PlayerWeekProjections.bulkCreate = async () => {};
  sleeperService.getNFLState = async () => ({
    data: { season: "2025", week: 1, season_type: "regular" },
    error: null,
  });
  sleeperService.getSleeperPlayerRegularSeasonStats = async () => ({
    data: {
      1: { week: "1", stats: { points: 10 } },
      2: { week: "3abc", stats: { points: 30 } },
      3: { week: "3", stats: { points: 20 } },
    },
    error: null,
  });
  sleeperService.getSleeperPlayerProjectedRegularSeasonStats = async () => ({
    data: {},
    error: null,
  });

  try {
    const invalid = await syncPlayerWeekStats(["2025abc"]);
    assert.equal(invalid.error.code, "INVALID_SYNC_SEASONS");

    let receivedPlayerId;
    sleeperService.getSleeperPlayerRegularSeasonStats = async (
      sleeperPlayerId,
    ) => {
      receivedPlayerId = sleeperPlayerId;
      return {
        data: {
          1: { week: "1", stats: { points: 10 } },
          2: { week: "3abc", stats: { points: 30 } },
          3: { week: "3", stats: { points: 20 } },
        },
        error: null,
      };
    };
    const result = await syncPlayerWeekStats([2025, 2025]);
    assert.equal(result.error, null);
    assert.equal(receivedPlayerId, "4046");
  } finally {
    Players.findAll = originals.findPlayers;
    PlayerWeekStats.findAll = originals.findStats;
    PlayerWeekProjections.findAll = originals.findProjections;
    PlayerWeekStats.bulkCreate = originals.bulkStats;
    PlayerWeekProjections.bulkCreate = originals.bulkProjections;
    sleeperService.getNFLState = originals.getNFLState;
    sleeperService.getSleeperPlayerRegularSeasonStats =
      originals.getActualStats;
    sleeperService.getSleeperPlayerProjectedRegularSeasonStats =
      originals.getProjectedStats;
  }
});

test("retries 503 and ECONNRESET Sleeper failures", async () => {
  const originals = {
    findPlayers: Players.findAll,
    findStats: PlayerWeekStats.findAll,
    findProjections: PlayerWeekProjections.findAll,
    bulkStats: PlayerWeekStats.bulkCreate,
    bulkProjections: PlayerWeekProjections.bulkCreate,
    getNFLState: sleeperService.getNFLState,
    getActualStats: sleeperService.getSleeperPlayerRegularSeasonStats,
    getProjectedStats:
      sleeperService.getSleeperPlayerProjectedRegularSeasonStats,
  };
  Players.findAll = async () => [
    { playerId: "player-1", sleeperPlayerId: "4046" },
  ];
  PlayerWeekStats.findAll = async () => [];
  PlayerWeekProjections.findAll = async () => [];
  PlayerWeekStats.bulkCreate = async () => {};
  PlayerWeekProjections.bulkCreate = async () => {};
  sleeperService.getNFLState = async () => ({
    data: { season: "2025", week: 1, season_type: "regular" },
    error: null,
  });

  try {
    await [
      {
        status: 503,
        code: "SLEEPER_STATS_REQUEST_FAILED",
        message: "Unavailable",
      },
      { status: 502, code: "ECONNRESET", message: "ECONNRESET" },
    ].reduce(async (previous, transientError) => {
      await previous;
      let requests = 0;
      sleeperService.getSleeperPlayerRegularSeasonStats = async () => {
        requests += 1;
        if (requests === 1) {
          return { data: null, error: transientError };
        }
        return {
          data: { 1: { week: 1, stats: { points: 10 } } },
          error: null,
        };
      };
      sleeperService.getSleeperPlayerProjectedRegularSeasonStats =
        async () => ({
          data: {},
          error: null,
        });

      const result = await syncPlayerWeekStats([2025]);
      assert.equal(result.error, null);
      assert.equal(requests, 2);
    }, Promise.resolve());
  } finally {
    Players.findAll = originals.findPlayers;
    PlayerWeekStats.findAll = originals.findStats;
    PlayerWeekProjections.findAll = originals.findProjections;
    PlayerWeekStats.bulkCreate = originals.bulkStats;
    PlayerWeekProjections.bulkCreate = originals.bulkProjections;
    sleeperService.getNFLState = originals.getNFLState;
    sleeperService.getSleeperPlayerRegularSeasonStats =
      originals.getActualStats;
    sleeperService.getSleeperPlayerProjectedRegularSeasonStats =
      originals.getProjectedStats;
  }
});
