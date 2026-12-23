import type { LeagueConfig } from "@/types/domain/league";
import type {
  TeamAnalysisData,
  TeamComparisonData,
} from "@/types/viewModels/teamAnalysis";

export interface SleeperLeagueStatusDTO {
  seasonYear: number | string;
  currentWeek: number | null;
  endWeek?: number | null;
  leagueStatus:
    | "pre_draft"
    | "drafting"
    | "in_season"
    | "post_season"
    | "complete"
    | string;
  seasonFinished: boolean;
}

export interface SleeperLeagueTeamsResponseDTO {
  teams: Array<{
    rosterId: number;
    teamName: string;
    default?: boolean;
  }>;
}

export interface SleeperTeamAnalysisResponseDTO {
  teamAnalysis: TeamAnalysisData;
}

export interface SleeperTeamComparisonResponseDTO {
  comparison: TeamComparisonData;
}

export interface PowerRankingDTO {
  rosterId: number;
  owner: string;
  teamName: string;
  totalPoints: number;
  wins: number;
  actualWins: number;
  expectedWins: number;
  luckIndex: number;
  actualStarterPoints: number;
  optimalStarterPoints: number;
  lineupEfficiency: number | null;
  lineupEfficiencyWeeksScored: number;
  lineupEfficiencyWeeksUnscored: number;
  lineupEfficiencyWeeksUnavailable: number;
  lineupEfficiencyMetadataWarnings: string[];
  championship: boolean;
  runnerUp: boolean;
  lastPlace: boolean;
  powerScore: number;
  rank: number;
  trend: string;
  rankChange: number;
  weeklyScores: WeeklyScoreDTO[];
}

export interface WeeklyScoreDTO {
  week: number;
  starterPoints: number;
  wins: number;
  losses: number;
  ties: number;
}

export interface CompleteSeasonDTO {
  finalPowerRankings: PowerRankingDTO[];
  playoffTeams: number;
}

export interface InSeasonDTO {
  powerRankings: PowerRankingDTO[];
  playoffTeams: number;
}

export interface PreDraftSeasonDTO {
  leagueId: string;
  seasonYear: number;
  leagueType: string;
  draftType: string;
  draftDate: string;
  scoringType: string;
  draftComplete: string;
  draftPosition: number | string | null;
  wavierType: string;
  rosterPositions: string[];
  scoringSettings?: LeagueConfig["scoringSettings"];
  IRSlots: number;
  playoffTeams: number;
  playoffWeeks: number;
  regularSeasonWeeks: number;
  taxiSlots: number;
  tradeDeadlineWeek: number | string;
  teams: Array<{
    teamName: string;
    ownerName: string;
    coOwners: string[];
  }>;
}

export interface SleeperSeasonDataResponseDTO {
  status:
    | "pre_draft"
    | "drafting"
    | "in_season"
    | "post_season"
    | "complete"
    | string;
  league: CompleteSeasonDTO | InSeasonDTO | PreDraftSeasonDTO;
}
