const cron = require("node-cron");
const { Op } = require("sequelize");
const { Players } = require("../models");
const sleeperService = require("../services/sleeper");
const { success, failure } = require("../util/result");

const UPSERT_CHUNK_SIZE = 500;
const CRON_EXPRESSION = "0 4 * * 0";
const UPSERT_FIELDS = [
  "firstName",
  "lastName",
  "fullName",
  "position",
  "team",
  "number",
  "status",
  "espnId",
  "yahooId",
  "rotoworldId",
  "fantasyPositions",
  "fantasyDataId",
  "metadata",
];
const COMPARED_FIELDS = [
  "fantasyDataId",
  "espnId",
  "yahooId",
  "rotoworldId",
  "firstName",
  "lastName",
  "fullName",
  "position",
  "fantasyPositions",
  "team",
  "number",
  "status",
  "metadata",
];

const nullableText = (value) => {
  if (value === undefined || value === null) return null;
  const text = String(value).trim();
  return text || null;
};

const nullableInteger = (value) => {
  if (value === undefined || value === null || value === "") return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
};

const buildFullName = (p) => {
  const sleeperFullName = nullableText(p.full_name);
  if (sleeperFullName) return sleeperFullName;

  const firstName = nullableText(p.first_name);
  const lastName = nullableText(p.last_name);
  if (firstName && lastName) return `${firstName} ${lastName}`;
  return firstName || lastName || null;
};

const normalizeJson = (value) => {
  if (value === undefined || value === null) return null;
  if (typeof value !== "object") return value;
  return JSON.parse(JSON.stringify(value));
};

const normalizeMetadata = (metadata) => {
  if (!metadata || typeof metadata !== "object") return null;
  return normalizeJson({
    college: nullableText(metadata.college),
    height: nullableText(metadata.height),
    weight: nullableInteger(metadata.weight),
    age: nullableInteger(metadata.age),
    birthCountry: nullableText(metadata.birthCountry),
    injuryStartDate: nullableText(metadata.injuryStartDate),
    injuryStatus: nullableText(metadata.injuryStatus),
    statsId: nullableInteger(metadata.statsId),
    rotowireId: nullableInteger(metadata.rotowireId),
    sportradarId: nullableText(metadata.sportradarId),
  });
};

const normalizePlayer = (id, p) => ({
  sleeperPlayerId: nullableText(id),
  fantasyDataId: nullableInteger(p.fantasy_data_id),
  espnId: nullableText(p.espn_id),
  yahooId: nullableText(p.yahoo_id),
  rotoworldId: nullableInteger(p.rotoworld_id),
  firstName: nullableText(p.first_name),
  lastName: nullableText(p.last_name),
  fullName: buildFullName(p),
  position: nullableText(p.position),
  fantasyPositions: Array.isArray(p.fantasy_positions)
    ? p.fantasy_positions
    : [],
  team: nullableText(p.team),
  number: nullableInteger(p.number),
  status: nullableText(p.status),
  metadata: normalizeMetadata({
    college: nullableText(p.college),
    height: nullableText(p.height),
    weight: nullableInteger(p.weight),
    age: nullableInteger(p.age),
    birthCountry: nullableText(p.birth_country),
    injuryStartDate: nullableText(p.injury_start_date),
    injuryStatus: nullableText(p.injury_status),
    statsId: nullableInteger(p.stats_id),
    rotowireId: nullableInteger(p.rotowire_id),
    sportradarId: nullableText(p.sportradar_id),
  }),
});

const normalizeExistingPlayer = (player) => ({
  sleeperPlayerId: nullableText(player.sleeperPlayerId),
  fantasyDataId: nullableInteger(player.fantasyDataId),
  espnId: nullableText(player.espnId),
  yahooId: nullableText(player.yahooId),
  rotoworldId: nullableInteger(player.rotoworldId),
  firstName: nullableText(player.firstName),
  lastName: nullableText(player.lastName),
  fullName: nullableText(player.fullName),
  position: nullableText(player.position),
  fantasyPositions: Array.isArray(player.fantasyPositions)
    ? player.fantasyPositions
    : [],
  team: nullableText(player.team),
  number: nullableInteger(player.number),
  status: nullableText(player.status),
  metadata: normalizeMetadata(player.metadata),
});

const stableValue = (value) => {
  if (Array.isArray(value)) {
    return JSON.stringify(value);
  }
  if (value !== null && typeof value === "object") {
    const sorted = Object.keys(value)
      .sort()
      .reduce(
        (result, key) => ({
          ...result,
          [key]: value[key],
        }),
        {},
      );
    return JSON.stringify(sorted);
  }
  return value === null ? null : String(value);
};

const playersDiffer = (existing, incoming) =>
  COMPARED_FIELDS.some(
    (field) =>
      stableValue(normalizeExistingPlayer(existing)[field]) !==
      stableValue(incoming[field]),
  );

const chunk = (values, size) => {
  const chunks = [];
  for (let index = 0; index < values.length; index += size) {
    chunks.push(values.slice(index, index + size));
  }
  return chunks;
};

const syncSleeperPlayers = async () => {
  try {
    const sleeperPlayersResult = await sleeperService.getSleeperPlayers();
    if (sleeperPlayersResult.error) return sleeperPlayersResult;
    const sleeperPlayers = sleeperPlayersResult.data;
    if (
      sleeperPlayers === null ||
      sleeperPlayers === undefined ||
      Array.isArray(sleeperPlayers) ||
      typeof sleeperPlayers !== "object" ||
      Object.keys(sleeperPlayers).length === 0
    ) {
      return failure(
        "No player data received",
        502,
        "EMPTY_SLEEPER_PLAYERS_RESPONSE",
      );
    }

    let skippedPlayerCount = 0;
    const playersById = new Map();
    Object.entries(sleeperPlayers).forEach(([id, p]) => {
      if (
        !p ||
        typeof p !== "object" ||
        !nullableText(id) ||
        !nullableText(p.position)
      ) {
        skippedPlayerCount += 1;
        return;
      }
      const normalized = normalizePlayer(id, p);
      playersById.set(normalized.sleeperPlayerId, normalized);
    });
    const players = [...playersById.values()];

    if (players.length === 0) {
      return success({
        syncedPlayerCount: 0,
        createdOrChangedCount: 0,
        unchangedCount: 0,
        skippedPlayerCount,
      });
    }

    const existingPlayers = await Players.findAll({
      attributes: ["sleeperPlayerId", ...COMPARED_FIELDS],
      where: {
        sleeperPlayerId: {
          [Op.in]: players.map((player) => player.sleeperPlayerId),
        },
      },
      raw: true,
    });
    const existingById = new Map(
      existingPlayers.map((player) => [
        nullableText(player.sleeperPlayerId),
        player,
      ]),
    );

    const changedPlayers = players.filter((incoming) => {
      const existing = existingById.get(incoming.sleeperPlayerId);
      return !existing || playersDiffer(existing, incoming);
    });

    await Promise.all(
      chunk(changedPlayers, UPSERT_CHUNK_SIZE).map((playerChunk) =>
        Players.bulkCreate(playerChunk, {
          updateOnDuplicate: UPSERT_FIELDS,
        }),
      ),
    );

    return success({
      syncedPlayerCount: players.length,
      createdOrChangedCount: changedPlayers.length,
      unchangedCount: players.length - changedPlayers.length,
      skippedPlayerCount,
    });
  } catch (err) {
    console.error("❌ Sleeper sync failed:", err.message);
    return failure(err, 500, "SLEEPER_PLAYER_SYNC_FAILED");
  }
};

// Optional scheduler
function scheduleSyncSleperPlayers() {
  return cron.schedule(CRON_EXPRESSION, async () => {
    const result = await syncSleeperPlayers();
    if (result.error) {
      console.error("Sleeper player sync did not complete", result.error);
    }
  });
}

// Export both
module.exports = {
  scheduleSyncSleperPlayers,
  syncSleeperPlayers,
  normalizePlayer,
  playersDiffer,
  CRON_EXPRESSION,
};
