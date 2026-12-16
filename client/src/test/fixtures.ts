import type { User } from "@/types/domain/user";
import type { FantasyLeague, Platform } from "@/types/viewModels/integrations";
import type { PowerRankingViewModel } from "@/types/viewModels/dashboard";
import type { RankedTeam } from "@/app/powerRankings/calc";

export const API_BASE_URL = "http://localhost:5000/api";

export const userFixture: User = {
  userId: 1,
  name: "Test User",
  email: "test@example.com",
};

export const makeLeague = (overrides: Partial<FantasyLeague> = {}): FantasyLeague => ({
  id: "db-league-1",
  leagueId: "sleeper-league-1",
  leagueName: "Test League",
  seasonYear: 2024,
  type: "redraft",
  fantasyPlatformId: "platform-1",
  ...overrides,
});

export const makeRanking = (
  overrides: Partial<PowerRankingViewModel> = {},
): PowerRankingViewModel => ({
  rosterId: 1,
  owner: "owner-1",
  teamName: "Team One",
  totalPoints: 1500,
  wins: 10,
  actualWins: 10,
  expectedWins: 8,
  luckIndex: 2,
  actualStarterPoints: 1500,
  optimalStarterPoints: 1600,
  lineupEfficiency: 93.75,
  lineupEfficiencyWeeksScored: 14,
  lineupEfficiencyWeeksUnscored: 0,
  lineupEfficiencyWeeksUnavailable: 0,
  lineupEfficiencyMetadataWarnings: [],
  championship: false,
  runnerUp: false,
  lastPlace: false,
  powerScore: 88,
  rank: 1,
  trend: "up",
  rankChange: 2,
  weeklyScores: [],
  ...overrides,
});

export const makeRankedTeam = (overrides: Partial<RankedTeam> = {}): RankedTeam => ({
  rosterId: 1,
  teamName: "Team One",
  owner: "owner-1",
  actualWins: 8,
  actualLosses: 5,
  actualTies: 0,
  pointsFor: 1500,
  powerScore: 1540,
  rank: 1,
  allPlayWins: 30,
  allPlayLosses: 18,
  allPlayTies: 0,
  championship: false,
  runnerUp: false,
  lastPlace: false,
  weeklyProgression: [],
  trend: "—",
  rankChange: 0,
  ...overrides,
});

export const makePlatform = (overrides: Partial<Platform> = {}): Platform => ({
  platform: "Sleeper",
  account: null,
  ...overrides,
});
