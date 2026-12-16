"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import type { FantasyLeague } from "@/types/viewModels/integrations";
import type {
  DashboardLeagueStatus,
  PowerRankingViewModel,
} from "@/types/viewModels/dashboard";
import {
  getSleeperLeagueStatus,
  getSleeperPowerRankingsSeasonData,
} from "@/api/sleeper";
import { LEAGUE_STATUS } from "@/constants/leagueStatusSleeper";
import { MainLayout } from "../components/MainLayout";
import { Protected } from "../components/Protected";
import { ErrorBoundary } from "../components/ErrorBoundary";
import LoadingSpinner from "../components/LoadingSpinner";
import HeaderControls from "../components/HeaderControls";
import { EmptyState } from "@/components/ui/empty-state";
import ViewToggle from "./components/ViewToggle";
import StandingsTable from "./components/StandingsTable";
import RankProgressionChart from "./components/RankProgressionChart";
import TeamQuickViewDrawer from "./components/TeamQuickViewDrawer";
import HowItsCalculated from "./components/HowItsCalculated";
import {
  computeRankProgression,
  deriveRecords,
  rankTeams,
  seedForPlayoffs,
  type RankedTeam,
} from "./calc";

type ApiResult<T> = [Error | null, T | null];

interface RankingsPayload {
  rankings: PowerRankingViewModel[];
  playoffTeams: number;
};

const toRankedTeams = (rankings: PowerRankingViewModel[]): RankedTeam[] => {
  const records = deriveRecords(rankings);
  const ranked = rankTeams(
    rankings.map((r) => {
      const derived = records.get(r.rosterId);
      return {
        rosterId: r.rosterId,
        teamName: r.teamName,
        owner: r.owner,
        actualWins: r.weeklyScores.reduce((sum, week) => sum + week.wins, 0),
        actualLosses: r.weeklyScores.reduce((sum, week) => sum + week.losses, 0),
        actualTies: r.weeklyScores.reduce((sum, week) => sum + week.ties, 0),
        pointsFor: r.totalPoints,
        powerScore: r.powerScore,
        rank: r.rank,
        allPlayWins: derived?.allPlayWins ?? 0,
        allPlayLosses: derived?.allPlayLosses ?? 0,
        allPlayTies: 0,
        championship: r.championship,
        runnerUp: r.runnerUp,
        lastPlace: r.lastPlace,
        weeklyProgression: [],
        trend: r.trend,
        rankChange: r.rankChange,
      };
    }),
  );

  const progression = computeRankProgression(
    rankings.map((r) => r.rosterId),
    new Map(rankings.map((r) => [r.rosterId, r.weeklyScores])),
    new Map(
      rankings.map((r) => [
        r.rosterId,
        {
          teamName: r.teamName,
          owner: r.owner,
          championship: r.championship,
          runnerUp: r.runnerUp,
          lastPlace: r.lastPlace,
        },
      ]),
    ),
  );

  return ranked.map((team) => ({
    ...team,
    weeklyProgression: progression.flatMap((p) => {
      const entry = p.teams.find((t) => t.rosterId === team.rosterId);
      return entry ? [{ week: p.week, rank: entry.rank }] : [];
    }),
  }));
};

export default function PowerRankingsPage() {
  const [selectedLeague, setSelectedLeague] = useState<FantasyLeague | null>(
    null,
  );
  const [loadingStatus, setLoadingStatus] = useState<boolean>(false);
  const [loadingData, setLoadingData] = useState<boolean>(false);
  const [error, setError] = useState<string>("");
  const [leagueMetaData, setLeagueMetaData] =
    useState<DashboardLeagueStatus | null>(null);
  const [selectedWeek, setSelectedWeek] = useState<number>(1);
  const [teams, setTeams] = useState<RankedTeam[]>([]);
  const [playoffTeams, setPlayoffTeams] = useState<number>(0);
  const [view, setView] = useState<"season" | "playoff">("season");
  const [selectedTeamId, setSelectedTeamId] = useState<number | null>(null);
  const [drawOpen, setDrawOpen] = useState(false);

  const dataRequestsRef = useRef(
    new Map<string, Promise<ApiResult<RankingsPayload>>>(),
  );
  const rankingsRequestKeyRef = useRef<string | null>(null);

  const loading = loadingStatus || loadingData;

  // Cleanup cache on unmount to prevent memory leaks
  useEffect(() => {
    const cache = dataRequestsRef.current;
    return () => {
      cache.clear();
    };
  }, []);

  useEffect(() => {
    if (!selectedLeague) return;

    let active = true;
    const leagueId = selectedLeague.id;

    const fetchStatus = async () => {
      const [requestError, status] = await getSleeperLeagueStatus(
        leagueId,
      );
      if (!active) return;

      if (requestError) {
        setError(requestError.message);
        setLeagueMetaData(null);
        setLoadingData(false);
      } else {
        setLeagueMetaData(status);
        if (status.currentWeek !== null) setSelectedWeek(status.currentWeek);
        setLoadingData(status.leagueStatus !== LEAGUE_STATUS.preDraft.value);
      }
      setLoadingStatus(false);
    };

    void fetchStatus().catch((requestError: unknown) => {
      if (!active) return;
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Unable to load league status",
      );
      setLeagueMetaData(null);
      setLoadingData(false);
      setLoadingStatus(false);
    });

    return () => {
      active = false;
    };
  }, [selectedLeague]);

  useEffect(() => {
    if (!selectedLeague || !leagueMetaData) return;
    if (leagueMetaData.leagueStatus === LEAGUE_STATUS.preDraft.value) {
      return;
    }

    const key = `${selectedLeague.id}:${selectedWeek}:power`;
    let active = true;
    rankingsRequestKeyRef.current = key;

    const fetchPowerRankings = async () => {
      const requests = dataRequestsRef.current;
      const existing = requests.get(key);

      if (existing) {
        const [requestError, payload] = await existing;
        if (!active || rankingsRequestKeyRef.current !== key) return;
        if (requestError) {
          setError(requestError.message);
          setTeams([]);
          setPlayoffTeams(0);
        } else if (payload && payload.rankings.length > 0) {
          setTeams(toRankedTeams(payload.rankings));
          setPlayoffTeams(payload.playoffTeams);
        } else {
          setTeams([]);
          setPlayoffTeams(0);
        }
        setLoadingData(false);
        return;
      }

      const request = (async (): Promise<
        ApiResult<RankingsPayload>
      > => {
        const [err, result] = await getSleeperPowerRankingsSeasonData(
          selectedLeague.id,
          selectedWeek,
        );
        if (err) {
          requests.delete(key);
          return [err, null];
        }
        const league = result?.league;
        const rankings =
          league && "powerRankings" in league
            ? league.powerRankings
            : league && "finalPowerRankings" in league
              ? league.finalPowerRankings
              : [];
        return [
          null,
          { rankings, playoffTeams: league?.playoffTeams ?? 0 },
        ];
      })();

      if (requests.size >= 10) {
        const oldestKey = requests.keys().next().value;
        if (oldestKey) requests.delete(oldestKey);
      }
      requests.set(key, request);

      const [requestError, payload] = await request;
      if (!active || rankingsRequestKeyRef.current !== key) return;

      if (requestError) {
        setError(requestError.message);
        setTeams([]);
        setPlayoffTeams(0);
      } else if (payload && payload.rankings.length > 0) {
        setTeams(toRankedTeams(payload.rankings));
        setPlayoffTeams(payload.playoffTeams);
      } else {
        setTeams([]);
        setPlayoffTeams(0);
      }
      setLoadingData(false);
    };

    void fetchPowerRankings().catch((requestError: unknown) => {
      if (!active || rankingsRequestKeyRef.current !== key) return;
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Unable to load power rankings",
      );
      setTeams([]);
      setLoadingData(false);
    });

    return () => {
      active = false;
      if (rankingsRequestKeyRef.current === key) {
        rankingsRequestKeyRef.current = null;
      }
    };
  }, [selectedLeague, leagueMetaData, selectedWeek]);

  const handleSelectWeek = useCallback((week: number) => {
    setError("");
    setLoadingData(true);
    setSelectedWeek(week);
  }, []);

  const handleGetLeagues = useCallback((availableLeagues: FantasyLeague[]) => {
    if (availableLeagues.length === 0) return;
    const latestLeague = availableLeagues.reduce((latest, league) =>
      league.seasonYear > latest.seasonYear ? league : latest,
    );
    setSelectedLeague((currentLeague) => {
      if (currentLeague) return currentLeague;
      return latestLeague;
    });
    setLoadingStatus(true);
    setLoadingData(false);
  }, []);

  const handleSelectLeague = useCallback((league: FantasyLeague) => {
    setLoadingStatus(true);
    setSelectedLeague(league);
    setTeams([]);
    setLeagueMetaData(null);
    setError("");
    setSelectedTeamId(null);
    setDrawOpen(false);
  }, []);

  const handleRowClick = useCallback((rosterId: number) => {
    setSelectedTeamId(rosterId);
    setDrawOpen(true);
  }, []);

  const handleViewChange = useCallback(
    (nextView: "season" | "playoff") => {
      if (nextView === "playoff" && playoffTeams <= 0) return;
      setView(nextView);
    },
    [playoffTeams],
  );

  const selectedTeam = teams.find((t) => t.rosterId === selectedTeamId) || null;
  const effectiveView = playoffTeams > 0 ? view : "season";
  const displayedTeams =
    effectiveView === "playoff"
      ? seedForPlayoffs(teams, playoffTeams)
      : teams;

  return (
    <Protected>
      <MainLayout
        title="Power Rankings"
        headerControls={
          <HeaderControls
            selectedLeague={selectedLeague}
            handleGetLeagues={handleGetLeagues}
            handleSelectLeague={handleSelectLeague}
            selectedWeek={selectedWeek}
            handleSelectWeek={handleSelectWeek}
            loading={loading}
            leagueMetaData={leagueMetaData}
          />
        }>
        <ErrorBoundary title="Power rankings failed to load">
          {loading ? (
            <div className="flex flex-col items-center justify-center gap-4 py-24">
              <LoadingSpinner />
              <p className="text-sm font-medium uppercase tracking-widest opacity-50">
                Fetching Rankings
              </p>
            </div>
          ) : error ? (
            <div
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 p-6 text-red-800">
              <h3 className="font-bold">Unable to load power rankings</h3>
              <p className="text-sm opacity-80">{error}</p>
            </div>
          ) : !selectedLeague ? (
            <EmptyState
              title="Connect a league to view power rankings"
              description="Select a league from the dropdown above to get started."
              icon="🏆"
            />
          ) : leagueMetaData?.leagueStatus === LEAGUE_STATUS.preDraft.value ? (
            <EmptyState
              title="Weekly stats are not available yet"
              description="Power rankings will appear once the season has scoring data."
              icon="⏳"
            />
          ) : teams.length === 0 ? (
            <EmptyState
              title="No ranking data available"
              description="Check back after scoring data is available."
              icon="📊"
            />
          ) : (
            <div className="space-y-8">
              <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
                <div>
                  <h2 className="text-2xl font-bold text-foreground">
                    Power Rankings
                  </h2>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Ranked by Power Score (total points + 5 per win + season
                    badge bonuses)
                  </p>
                </div>
                <ViewToggle
                  view={effectiveView}
                  onViewChange={handleViewChange}
                  playoffTeams={playoffTeams}
                />
              </div>

              <div className="rounded-2xl border border-border bg-background p-6">
                <h3 className="mb-4 text-lg font-bold text-foreground">
                  {effectiveView === "season" ? "Season Rankings" : "Playoff Seeding"}
                </h3>
                <StandingsTable
                  teams={displayedTeams}
                  onRowClick={handleRowClick}
                  playoffSeeds={effectiveView === "playoff" ? playoffTeams : undefined}
                />
              </div>

              {teams.length > 0 && teams[0].weeklyProgression.length > 0 && (
                <div className="rounded-2xl border border-border bg-background p-6">
                  <h3 className="mb-4 text-lg font-bold text-foreground">
                    Rank Progression
                  </h3>
                  <RankProgressionChart
                    progression={teams[0].weeklyProgression.map((p) => ({
                      week: p.week,
                      teams: teams
                        .filter((t) =>
                          t.weeklyProgression.some((wp) => wp.week === p.week),
                        )
                        .map((t) => ({
                          rosterId: t.rosterId,
                          rank:
                            t.weeklyProgression.find((wp) => wp.week === p.week)
                              ?.rank || t.rank,
                        })),
                    }))}
                    teamId={selectedTeamId || undefined}
                  />
                </div>
              )}

              <HowItsCalculated />
            </div>
          )}
        </ErrorBoundary>
      </MainLayout>

      <TeamQuickViewDrawer
        team={selectedTeam}
        open={drawOpen}
        onClose={() => setDrawOpen(false)}
      />
    </Protected>
  );
}
