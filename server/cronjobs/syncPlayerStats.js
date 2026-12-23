/* eslint-disable no-await-in-loop */
const cron = require("node-cron");
const { Op } = require("sequelize");
const {
  Players,
  PlayerWeekStats,
  PlayerWeekProjections,
  Jobs,
} = require("../models");
const sleeperService = require("../services/sleeper");
const { regularSeasonWeeks } = require("../constants/nflState");
const { success, failure } = require("../util/result");

const BULK_WRITE_CHUNK_SIZE = 500;
const SYNC_CONCURRENCY = 5;
const RETRY_DELAY_MS = 250;

const normalizeSeason = (season) => {
  if (typeof season === "number") {
    return Number.isInteger(season) && season > 0 ? season : null;
  }
  if (typeof season !== "string") return null;
  const trimmed = season.trim();
  if (!/^\d+$/.test(trimmed)) return null;
  const normalized = Number(trimmed);
  return Number.isSafeInteger(normalized) && normalized > 0 ? normalized : null;
};

const normalizeWeek = (week) => {
  if (typeof week === "number") {
    return Number.isInteger(week) && week > 0 ? week : null;
  }
  if (typeof week !== "string") return null;
  const trimmed = week.trim();
  if (!/^\d+$/.test(trimmed)) return null;
  const normalized = Number(trimmed);
  return Number.isSafeInteger(normalized) && normalized > 0 ? normalized : null;
};

const normalizeSleeperPlayerId = (value) =>
  value === undefined || value === null ? null : String(value).trim() || null;

const normalizeComparableJson = (value) => {
  if (Array.isArray(value)) {
    return value.map(normalizeComparableJson);
  }
  if (value && typeof value === "object") {
    return Object.keys(value)
      .sort()
      .reduce(
        (normalized, key) => ({
          ...normalized,
          [key]: normalizeComparableJson(value[key]),
        }),
        {},
      );
  }
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : null;
  }
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (trimmed !== "" && /^-?\d+(?:\.\d+)?$/.test(trimmed)) {
      const number = Number(trimmed);
      if (Number.isFinite(number)) return number;
    }
  }
  return value;
};

const stableJson = (value) =>
  JSON.stringify(normalizeComparableJson(value ?? null));

const chunk = (values, size) => {
  const chunks = [];
  for (let index = 0; index < values.length; index += size) {
    chunks.push(values.slice(index, index + size));
  }
  return chunks;
};

const mapWithConcurrency = async (items, concurrency, worker) => {
  const results = [];
  let nextIndex = 0;

  const runNext = async () => {
    const index = nextIndex;
    if (index >= items.length) return;
    nextIndex += 1;
    results[index] = await worker(items[index], index);
    await runNext();
  };

  await Promise.all(
    Array.from({ length: Math.min(concurrency, items.length) }, () =>
      runNext(),
    ),
  );
  return results;
};

const isTransientSleeperError = (error) =>
  error &&
  ([500, 503, 504, 429, 502, 408].includes(error.status) ||
    error.status === 502 ||
    error.status === 408 ||
    /500|503|504|429|502|408|timeout|timed out|ETIMEDOUT|ECONNABORTED|ECONNRESET/i.test(
      `${error.code || ""} ${error.message || ""}`,
    ));

const sleep = (milliseconds) =>
  new Promise((resolve) => {
    setTimeout(resolve, milliseconds);
  });

const callSleeperWithRetry = async (request, taskIndex) => {
  const result = await request();
  if (!result.error || !isTransientSleeperError(result.error)) return result;

  await sleep(RETRY_DELAY_MS + 50 * (taskIndex % SYNC_CONCURRENCY));
  return request();
};

const normalizePayloadByWeek = (payload, maxWeek) => {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return new Map();
  }

  const byWeek = new Map();
  Object.entries(payload).forEach(([payloadWeek, weekData]) => {
    if (!weekData || typeof weekData !== "object") return;
    const week = normalizeWeek(
      weekData.week === undefined ? payloadWeek : weekData.week,
    );
    if (week === null || week < 1 || week > maxWeek) return;
    byWeek.set(week, weekData);
  });
  return byWeek;
};

const buildExistingMap = (rows) =>
  new Map(
    rows.flatMap((row) => {
      const week = normalizeWeek(row.week);
      return week === null ? [] : [[`${row.playerId}:${week}`, row]];
    }),
  );

const hasCompleteHistoricalCoverage = (
  playerIds,
  maxWeek,
  existingStats,
  existingProjections,
) => {
  if (playerIds.length === 0 || maxWeek < 1) return true;
  return playerIds.every((playerId) =>
    Array.from({ length: maxWeek }, (_, index) => index + 1).every((week) => {
      const key = `${playerId}:${week}`;
      return existingStats.has(key) && existingProjections.has(key);
    }),
  );
};

/**
 * Determine which seasons to sync (historical + current)
 * @param {number} yearsBack - number of historical seasons
 * @returns array of seasons
 */

/**
 * Core function to sync PlayerWeekStats and PlayerWeekProjections for given seasons
 * @param {number[]} seasons - array of seasons
 */
const syncPlayerWeekStats = async (seasons) => {
  try {
    if (!Array.isArray(seasons) || seasons.length === 0) {
      return failure(
        "Seasons must be a non-empty array of integers",
        400,
        "INVALID_SYNC_SEASONS",
      );
    }
    const normalizedValues = seasons.map((season) => normalizeSeason(season));
    if (normalizedValues.some((season) => season === null)) {
      return failure(
        "Season values must be positive integers",
        400,
        "INVALID_SYNC_SEASONS",
      );
    }
    const normalizedSeasons = [...new Set(normalizedValues)];

    const players = await Players.findAll({
      attributes: ["playerId", "sleeperPlayerId"],
      where: { sleeperPlayerId: { [Op.ne]: null } },
      raw: true,
    });
    const normalizedPlayers = players.flatMap((player) => {
      const sleeperPlayerId = normalizeSleeperPlayerId(player.sleeperPlayerId);
      return sleeperPlayerId ? [{ ...player, sleeperPlayerId }] : [];
    });

    // Get current NFL state to determine current week
    const nflStateResult = await sleeperService.getNFLState();
    if (nflStateResult.error) return nflStateResult;
    const nflState = nflStateResult.data;
    const currentSeason = normalizeSeason(nflState?.season);
    if (currentSeason === null) {
      return failure(
        "NFL state returned an invalid season",
        502,
        "INVALID_NFL_STATE_SEASON",
      );
    }
    const currentWeek = normalizeWeek(nflState?.week);
    if (
      nflState?.season_type === "regular" &&
      normalizedSeasons.includes(currentSeason) &&
      currentWeek === null
    ) {
      return failure(
        "NFL state returned an invalid week",
        502,
        "INVALID_NFL_STATE_WEEK",
      );
    }
    const syncErrors = [];
    const playerIds = normalizedPlayers.map((player) => player.playerId);
    const historicalSeasonsToSkip = new Set();

    await Promise.all(
      normalizedSeasons.map(async (season) => {
        if (season === currentSeason) return;
        const maxWeek = regularSeasonWeeks;
        const [historicalStats, historicalProjections] = await Promise.all([
          PlayerWeekStats.findAll({
            attributes: ["playerId", "week"],
            where: {
              playerId: { [Op.in]: playerIds },
              season,
              source: "sleeper",
              week: { [Op.between]: [1, maxWeek] },
            },
            raw: true,
          }),
          PlayerWeekProjections.findAll({
            attributes: ["playerId", "week"],
            where: {
              playerId: { [Op.in]: playerIds },
              season,
              source: "sleeper",
              week: { [Op.between]: [1, maxWeek] },
            },
            raw: true,
          }),
        ]);

        if (
          hasCompleteHistoricalCoverage(
            playerIds,
            maxWeek,
            buildExistingMap(historicalStats),
            buildExistingMap(historicalProjections),
          )
        ) {
          historicalSeasonsToSkip.add(season);
        }
      }),
    );

    const tasks = normalizedSeasons.flatMap((season) =>
      normalizedPlayers.map((player) => ({ player, season })),
    );
    const resultCounts = {
      fetchedPlayerSeasonCount: 0,
      skippedPlayerSeasonCount: 0,
      changedStatWeekCount: 0,
      changedProjectionWeekCount: 0,
    };
    const changedStatsByKey = new Map();
    const changedProjectionsByKey = new Map();

    await mapWithConcurrency(
      tasks,
      SYNC_CONCURRENCY,
      async (task, taskIndex) => {
        const { player, season } = task;
        const maxWeek =
          season === currentSeason && nflState.season_type === "regular"
            ? currentWeek || 1
            : regularSeasonWeeks;

        if (historicalSeasonsToSkip.has(season)) {
          resultCounts.skippedPlayerSeasonCount += 1;
          return;
        }

        resultCounts.fetchedPlayerSeasonCount += 1;

        const [existingStatsRows, existingProjectionRows] = await Promise.all([
          PlayerWeekStats.findAll({
            attributes: ["id", "playerId", "season", "week", "stats", "source"],
            where: {
              playerId: player.playerId,
              season,
              source: "sleeper",
              week: { [Op.between]: [1, maxWeek] },
            },
            raw: true,
          }),
          PlayerWeekProjections.findAll({
            attributes: [
              "id",
              "playerId",
              "season",
              "week",
              "projections",
              "source",
            ],
            where: {
              playerId: player.playerId,
              season,
              source: "sleeper",
              week: { [Op.between]: [1, maxWeek] },
            },
            raw: true,
          }),
        ]);
        const existingStats = buildExistingMap(existingStatsRows);
        const existingProjections = buildExistingMap(existingProjectionRows);

        const weeklyStatsResult = await callSleeperWithRetry(
          () =>
            sleeperService.getSleeperPlayerRegularSeasonStats(
              player.sleeperPlayerId,
              season,
              "week",
            ),
          taskIndex,
        );
        if (weeklyStatsResult.error) {
          const message = `Actual stats for player ${player.sleeperPlayerId}, season ${season}: ${weeklyStatsResult.error.message}`;
          syncErrors.push(message);
          console.error(message);
        }

        const projectedStatsResult = await callSleeperWithRetry(
          () =>
            sleeperService.getSleeperPlayerProjectedRegularSeasonStats(
              player.sleeperPlayerId,
              season,
              "week",
            ),
          taskIndex,
        );
        if (projectedStatsResult.error) {
          const message = `Projected stats for player ${player.sleeperPlayerId}, season ${season}: ${projectedStatsResult.error.message}`;
          syncErrors.push(message);
          console.error(message);
        }

        const weeklyStats = normalizePayloadByWeek(
          weeklyStatsResult.data,
          maxWeek,
        );
        const projectedStats = normalizePayloadByWeek(
          projectedStatsResult.data,
          maxWeek,
        );
        const workerChangedStats = [];
        const workerChangedProjections = [];

        weeklyStats.forEach((weekData, week) => {
          const key = `${player.playerId}:${week}`;
          const existing = existingStats.get(key);
          if (
            existing &&
            existing.source === "sleeper" &&
            stableJson(existing.stats) === stableJson(weekData.stats)
          ) {
            return;
          }
          const row = {
            ...(existing ? { id: existing.id } : {}),
            playerId: player.playerId,
            season,
            week,
            stats: weekData.stats,
            source: "sleeper",
          };
          workerChangedStats.push(row);
          changedStatsByKey.set(`${player.playerId}:${season}:${week}`, row);
        });

        projectedStats.forEach((weekData, week) => {
          const key = `${player.playerId}:${week}`;
          const existing = existingProjections.get(key);
          if (
            existing &&
            existing.source === "sleeper" &&
            stableJson(existing.projections) === stableJson(weekData.stats)
          ) {
            return;
          }
          const row = {
            ...(existing ? { id: existing.id } : {}),
            playerId: player.playerId,
            season,
            week,
            projections: weekData.stats,
            source: "sleeper",
          };
          workerChangedProjections.push(row);
          changedProjectionsByKey.set(
            `${player.playerId}:${season}:${week}`,
            row,
          );
        });

        resultCounts.changedStatWeekCount += workerChangedStats.length;
        resultCounts.changedProjectionWeekCount +=
          workerChangedProjections.length;
      },
    );

    const changedStats = [...changedStatsByKey.values()];
    const changedProjections = [...changedProjectionsByKey.values()];

    await Promise.all([
      ...chunk(changedStats, BULK_WRITE_CHUNK_SIZE).map((rows) =>
        PlayerWeekStats.bulkCreate(rows, {
          updateOnDuplicate: ["stats"],
        }),
      ),
      ...chunk(changedProjections, BULK_WRITE_CHUNK_SIZE).map((rows) =>
        PlayerWeekProjections.bulkCreate(rows, {
          updateOnDuplicate: ["projections"],
        }),
      ),
    ]);

    return success({
      syncedSeasons: normalizedSeasons,
      errors: syncErrors,
      ...resultCounts,
    });
  } catch (err) {
    console.error("PlayerWeekStats sync failed:", err);
    return failure(err, 500, "PLAYER_WEEK_STATS_SYNC_FAILED");
  }
};

/**
 * Historical backfill (runs only once)
 * @param {number} yearsBack - number of years to backfill
 */
const backfillHistoricalStatsOnce = async () => {
  try {
    const jobName = "historicalStatsBackfill";

    // Check if already done
    const job = await Jobs.findOne({ where: { name: jobName } });
    if (job?.done) {
      return success({ skipped: true, reason: "already completed" });
    }

    // Run historical backfill
    const nflStateResult = await sleeperService.getNFLState();
    if (nflStateResult.error) return nflStateResult;
    const nflState = nflStateResult.data;

    // Only include regular seasons
    const season = normalizeSeason(nflState.season);
    if (season === null) {
      return failure(
        "NFL state returned an invalid season",
        502,
        "INVALID_NFL_STATE_SEASON",
      );
    }
    const seasons = [season];

    // Call syncPlayerWeekStats
    const syncResult = await syncPlayerWeekStats(seasons);
    if (syncResult.error) return syncResult;

    if (syncResult.data.errors.length > 0) {
      await Jobs.upsert({
        name: jobName,
        done: false,
        completedAt: null,
      });
      return success({
        backfilledSeasons: syncResult.data.syncedSeasons,
        incomplete: true,
        errors: syncResult.data.errors,
      });
    }

    // Mark as done
    await Jobs.upsert({
      name: jobName,
      done: true,
      completedAt: new Date(),
    });
    return success({ backfilledSeasons: seasons });
  } catch (error) {
    return failure(error, 500, "HISTORICAL_STATS_BACKFILL_FAILED");
  }
};

/**
 * Daily cron for syncing only current season
 */
const runScheduledPlayerStatsSync = async () => {
  // daily at 6:00 UTC

  try {
    /**
     * 1. Run historical backfill ONCE
     * Safe to call every day — Jobs table prevents re-run
     */
    const backfillResult = await backfillHistoricalStatsOnce();
    if (backfillResult.error) {
      console.error(
        "Historical player stats backfill failed",
        backfillResult.error,
      );
    } else if (backfillResult.data?.incomplete) {
      console.warn(
        "Historical player stats backfill is incomplete; it will retry",
        backfillResult.data.errors,
      );
    }

    /**
     * 2️. Run daily sync for current season only
     */

    const nflStateResult = await sleeperService.getNFLState();
    if (nflStateResult.error) {
      console.error(
        "Unable to read NFL state for player sync",
        nflStateResult.error,
      );
      return;
    }
    const nflState = nflStateResult.data;

    if (nflState?.season_type === "regular") {
      const season = normalizeSeason(nflState.season);
      if (season === null) {
        console.error("Unable to read a valid season for player sync");
        return;
      }
      const syncResult = await syncPlayerWeekStats([season]);
      if (syncResult.error) {
        console.error("Current player stats sync failed", syncResult.error);
      }
    }
  } catch (err) {
    console.error("❌ Cron Job failed:", err.message);
  }
};

const scheduleSyncSleperPlayersStats = () =>
  cron.schedule("0 6 * * *", runScheduledPlayerStatsSync);

// Export functions
module.exports = {
  syncPlayerWeekStats,
  scheduleSyncSleperPlayersStats,
  runScheduledPlayerStatsSync,
};
