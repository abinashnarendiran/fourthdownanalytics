import { createRequire } from "node:module";
import { afterEach, expect, test } from "vitest";

const require = createRequire(import.meta.url);
const cron = require("node-cron");
const { Players } = require("../models");
const sleeperService = require("../services/sleeper");
const {
  CRON_EXPRESSION,
  normalizePlayer,
  scheduleSyncSleperPlayers,
  syncSleeperPlayers,
} = require("../cronjobs/syncSleeperPlayers");

const originalMethods = {
  getSleeperPlayers: sleeperService.getSleeperPlayers,
  findAll: Players.findAll,
  bulkCreate: Players.bulkCreate,
  schedule: cron.schedule,
};

afterEach(() => {
  sleeperService.getSleeperPlayers = originalMethods.getSleeperPlayers;
  Players.findAll = originalMethods.findAll;
  Players.bulkCreate = originalMethods.bulkCreate;
  cron.schedule = originalMethods.schedule;
});

function successPlayerPayload(data) {
  return { data, error: null };
}

test("upserts only new or changed rows and skips malformed entries", async () => {
  const unchanged = normalizePlayer("unchanged", {
    position: "QB",
    first_name: "Unchanged",
    last_name: "Player",
  });
  const changed = normalizePlayer("changed", {
    position: "RB",
    first_name: "Changed",
    last_name: "Player",
    team: "NEW",
  });

  sleeperService.getSleeperPlayers = async () =>
    successPlayerPayload({
      unchanged: {
        position: "QB",
        first_name: "Unchanged",
        last_name: "Player",
      },
      changed: {
        position: "RB",
        first_name: "Changed",
        last_name: "Player",
        team: "NEW",
      },
      new: {
        position: "WR",
        first_name: "New",
        last_name: "Player",
        fantasy_positions: ["WR", "FLEX"],
      },
      missingPosition: {
        first_name: "Missing",
        last_name: "Position",
      },
      "": {
        position: "TE",
      },
      nullEntry: null,
    });

  Players.findAll = async () => [
    {
      ...unchanged,
      fantasyPositions: [],
      metadata: {},
    },
    {
      ...changed,
      team: "OLD",
      fantasyPositions: [],
      metadata: {},
    },
  ];

  const writes = [];
  Players.bulkCreate = async (rows, options) => {
    writes.push({ rows, options });
  };

  const result = await syncSleeperPlayers();

  expect(result.error).toBeNull();
  expect(result.data.syncedPlayerCount).toBe(3);
  expect(result.data.createdOrChangedCount).toBe(2);
  expect(result.data.unchangedCount).toBe(1);
  expect(result.data.skippedPlayerCount).toBe(3);
  expect(writes).toHaveLength(1);
  expect(writes[0].rows.map((row) => row.sleeperPlayerId)).toEqual([
    "changed",
    "new",
  ]);
  expect(writes[0].options.updateOnDuplicate).toContain("metadata");
});

test("bulkCreate uses chunks of 500", async () => {
  const payload = {};
  for (let index = 0; index < 501; index += 1) {
    payload[`player-${index}`] = {
      position: "QB",
      first_name: `Player`,
      last_name: `${index}`,
    };
  }

  sleeperService.getSleeperPlayers = async () => successPlayerPayload(payload);
  Players.findAll = async () => [];

  const chunkSizes = [];
  Players.bulkCreate = async (rows) => {
    chunkSizes.push(rows.length);
  };

  const result = await syncSleeperPlayers();

  expect(result.error).toBeNull();
  expect(result.data.createdOrChangedCount).toBe(501);
  expect(chunkSizes).toEqual([500, 1]);
});

test("fullName avoids null null and keeps projection fields", () => {
  expect(
    normalizePlayer("first-last", {
      position: "RB",
      first_name: "Jane",
      last_name: "Doe",
    }).fullName,
  ).toBe("Jane Doe");
  expect(
    normalizePlayer("first-only", {
      position: "WR",
      first_name: "Jane",
    }).fullName,
  ).toBe("Jane");
  expect(
    normalizePlayer("empty-name", {
      position: "TE",
    }).fullName,
  ).toBeNull();

  const projectionPlayer = normalizePlayer("projection", {
    position: "QB",
    first_name: "Projection",
    last_name: "Player",
    team: "PRO",
    fantasy_positions: ["QB"],
  });
  expect(projectionPlayer).toMatchObject({
    sleeperPlayerId: "projection",
    firstName: "Projection",
    lastName: "Player",
    team: "PRO",
    fantasyPositions: ["QB"],
  });
});

test("Sleeper IDs are trimmed and whitespace-only IDs are skipped", async () => {
  sleeperService.getSleeperPlayers = async () =>
    successPlayerPayload({
      " 4046 ": {
        position: "QB",
        first_name: "Trimmed",
        last_name: "Player",
      },
      "   ": {
        position: "RB",
        first_name: "Blank",
        last_name: "Player",
      },
    });
  Players.findAll = async () => [];
  const writes = [];
  Players.bulkCreate = async (rows) => {
    writes.push(...rows);
  };

  const result = await syncSleeperPlayers();

  expect(result.error).toBeNull();
  expect(result.data.syncedPlayerCount).toBe(1);
  expect(result.data.skippedPlayerCount).toBe(1);
  expect(writes.map((row) => row.sleeperPlayerId)).toEqual(["4046"]);
});

test("missing, array, and empty payloads fail as empty responses", async () => {
  await Promise.all(
    [null, [], {}, undefined].map(async (payload) => {
      sleeperService.getSleeperPlayers = async () => ({
        data: payload,
        error: null,
      });
      const result = await syncSleeperPlayers();
      expect(result.error).toMatchObject({
        code: "EMPTY_SLEEPER_PLAYERS_RESPONSE",
        status: 502,
      });
    }),
  );
});

test("scheduler uses Sunday at 4 AM and keeps the existing export", () => {
  expect(CRON_EXPRESSION).toBe("0 4 * * 0");
  let scheduledExpression;
  cron.schedule = (expression) => {
    scheduledExpression = expression;
    return "scheduled";
  };

  expect(scheduleSyncSleperPlayers()).toBe("scheduled");
  expect(scheduledExpression).toBe("0 4 * * 0");
});
