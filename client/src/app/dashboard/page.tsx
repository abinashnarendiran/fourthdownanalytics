"use client";

import React, { useState, useEffect, useRef } from "react";
import { MainLayout } from "../components/MainLayout";
import { Protected } from "../components/Protected";
import type { FantasyLeague } from "@/types/viewModels/integrations";
import {
  getSleeperPowerRankingsSeasonData,
  getSleeperLeagueStatus,
} from "@/api/sleeper";
import { LeagueStatusCard } from "../components/LeagueStatusCard";
import LoadingSpinner from "../components/LoadingSpinner";
import InSeason from "./InSeason/InSeason";
import CurrentWeekSelector from "../components/CurrentWeekSelector";
import CompleteSeason from "./CompleteSeason/CompleteSeason";
import PreDraft from "./PreDraftSeason/PreDraft";
import { LEAGUE_STATUS } from "@/constants/leagueStatusSleeper";
import type {
  DashboardLeagueStatus,
  DashboardSeasonData,
} from "@/types/viewModels/dashboard";
import LeagueSelector from "../components/LeagueSelector";
import { ErrorBoundary } from "../components/ErrorBoundary";
import { clampWeek } from "@/utils/week";

export const Dashboard = () => {
  const [leagues, setLeagues] = useState<FantasyLeague[]>([]);
  const [selectedLeague, setSelectedLeague] = useState<FantasyLeague | null>(
    null,
  );
  const [selectedWeek, setSelectedWeek] = useState<number>(1);
  const [dataFound, setDataFound] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string>("");
  const [leagueMetaData, setLeagueMetaData] =
    useState<DashboardLeagueStatus | null>(null);
  const [seasonData, setSeasonData] = useState<DashboardSeasonData | null>(
    null,
  );
  const latestLeagueRequestIdRef = useRef(0);
  const latestWeekRequestIdRef = useRef(0);
  const selectedLeagueIdRef = useRef<string | null>(null);

  const handleGetLeagues = (data: FantasyLeague[]) => setLeagues(data);

  const handleSelectLeague = async (league: FantasyLeague) => {
    selectedLeagueIdRef.current = league.id;
    const requestId = ++latestLeagueRequestIdRef.current;
    ++latestWeekRequestIdRef.current;
    setSeasonData(null);
    setSelectedLeague(league);
    setSelectedWeek(1);
    setLoading(true);
    try {
      await fetchLeagueData(league.id, 1, true, requestId);
    } finally {
      if (requestId === latestLeagueRequestIdRef.current) setLoading(false);
    }
  };

  useEffect(() => {
    const fetchLatestLeague = async () => {
      if (leagues.length === 0) return;
      const latestLeague = leagues.reduce((prev, curr) =>
        curr.seasonYear > prev.seasonYear ? curr : prev,
      );
      if (
        !selectedLeague ||
        (selectedLeague.id !== latestLeague.id && !dataFound)
      ) {
        selectedLeagueIdRef.current = latestLeague.id;
        const requestId = ++latestLeagueRequestIdRef.current;
        ++latestWeekRequestIdRef.current;
        setLoading(true);
        setSelectedLeague(latestLeague);
        try {
          await fetchLeagueData(latestLeague.id, 1, true, requestId);
          if (requestId === latestLeagueRequestIdRef.current) setDataFound(true);
        } finally {
          if (requestId === latestLeagueRequestIdRef.current) setLoading(false);
        }
      }
    };
    fetchLatestLeague();
  }, [leagues, dataFound]);

  const fetchLeagueData = async (
    id: string,
    requestedWeek: number,
    useCurrentWeek = false,
    requestId = ++latestLeagueRequestIdRef.current,
  ) => {
    try {
      setError("");
      const sleeperStatus = await getSleeperLeagueStatus(id);
      if (
        requestId !== latestLeagueRequestIdRef.current ||
        selectedLeagueIdRef.current !== id
      ) return;

      if (sleeperStatus[0] !== null) {
        setError(sleeperStatus[0].message);
        setLeagueMetaData(null);
        setSeasonData(null);
        return;
      }

      const status = sleeperStatus[1];
      if (
        requestId !== latestLeagueRequestIdRef.current ||
        selectedLeagueIdRef.current !== id
      ) return;
      setLeagueMetaData(status);
      const endWeek =
        typeof status.endWeek === "number" &&
        Number.isFinite(status.endWeek) &&
        status.endWeek >= 1
          ? Math.trunc(status.endWeek)
          : 18;
      const seasonWeek = clampWeek(
        useCurrentWeek ? status.currentWeek : requestedWeek,
        endWeek,
      );
      if (
        requestId !== latestLeagueRequestIdRef.current ||
        selectedLeagueIdRef.current !== id
      ) return;
      setSelectedWeek(seasonWeek);
      const data = await getSleeperPowerRankingsSeasonData(id, seasonWeek);
      if (
        requestId !== latestLeagueRequestIdRef.current ||
        selectedLeagueIdRef.current !== id
      ) return;
      if (data[0] === null) {
        setSeasonData(data[1].league);
      } else {
        setError(data[0].message);
        setSeasonData(null);
      }
    } catch (requestError) {
      if (
        requestId !== latestLeagueRequestIdRef.current ||
        selectedLeagueIdRef.current !== id
      ) return;
      if (
        requestError instanceof DOMException &&
        requestError.name === "AbortError"
      ) return;
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Unable to load league data",
      );
      setSeasonData(null);
    }
  };

  const handleSelectWeek = async (week: number) => {
    const weekRequestId = ++latestWeekRequestIdRef.current;
    const requestId = ++latestLeagueRequestIdRef.current;
    const endWeek = leagueMetaData?.endWeek ?? 18;
    const safeWeek = clampWeek(week, endWeek);
    setSelectedWeek(safeWeek);
    setSeasonData(null);
    setLoading(true);
    const selectedLeagueDataId = selectedLeague?.id || "";
    try {
      await fetchLeagueData(selectedLeagueDataId, safeWeek, false, requestId);
    } finally {
      if (
        requestId === latestLeagueRequestIdRef.current &&
        weekRequestId === latestWeekRequestIdRef.current
      ) setLoading(false);
    }
  };

  const headerControls = (
    <div className="flex items-center gap-4">
      <div className="flex flex-col">
        <LeagueSelector
          selected={selectedLeague ?? undefined}
          onGetLeagues={handleGetLeagues}
          onSelect={handleSelectLeague}
          disabled={loading}
        />
      </div>

      {(leagueMetaData?.leagueStatus === LEAGUE_STATUS.inSeason.value ||
        leagueMetaData?.leagueStatus === LEAGUE_STATUS.postSeason.value) && (
        <div className="flex flex-col">
          <CurrentWeekSelector
            currentWeek={selectedWeek}
            startWeek={1}
            endWeek={leagueMetaData?.endWeek ?? 18}
            disabled={loading}
            onSelect={handleSelectWeek}
          />
        </div>
      )}
    </div>
  );

  return (
    <Protected>
      <MainLayout
        title="Dashboard"
        headerControls={headerControls}>
        <ErrorBoundary
          key={`${selectedLeague?.id ?? "none"}:${selectedWeek}`}
          title="Dashboard failed to load">
          {loading ? (
            <div className="flex flex-col items-center justify-center py-24 gap-4">
              <LoadingSpinner />
              <p className="text-sm font-medium opacity-50 tracking-widest uppercase">
                Fetching Stats
              </p>
            </div>
          ) : error ? (
            <div className="bg-red-50 border border-red-200 text-red-800 p-6 rounded-xl">
              <h3 className="font-bold">Sync Error</h3>
              <p className="text-sm opacity-80">{error}</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              {/* MAIN ANALYTICS COLUMN */}
              <div className="lg:col-span-8">
                {leagueMetaData && seasonData ? (
                  <div className="bg-white rounded-2xl border border-border shadow-sm p-8 min-h-150">
                    <header className="flex justify-between items-center mb-8">
                      <h3 className="text-xl font-bold">Season Performance</h3>
                      <div className="text-xs font-bold px-2 py-1 bg-accent/10 text-accent rounded uppercase">
                        Live Data
                      </div>
                    </header>
                    {leagueMetaData.leagueStatus ===
                      LEAGUE_STATUS.complete.value &&
                      "finalPowerRankings" in seasonData && (
                        <CompleteSeason seasonData={seasonData} />
                      )}
                    {leagueMetaData.leagueStatus ===
                      LEAGUE_STATUS.preDraft.value &&
                      "teams" in seasonData && (
                        <PreDraft seasonData={seasonData} />
                      )}

                    {leagueMetaData.leagueStatus ===
                      LEAGUE_STATUS.inSeason.value &&
                      "powerRankings" in seasonData && (
                        <InSeason seasonData={seasonData} />
                      )}
                    {leagueMetaData.leagueStatus ===
                      LEAGUE_STATUS.postSeason.value &&
                      "powerRankings" in seasonData && (
                        <InSeason seasonData={seasonData} />
                      )}
                  </div>
                ) : (
                  <div className="h-96 border-2 border-dashed border-border rounded-2xl flex items-center justify-center opacity-30 text-lg font-medium">
                    Connect a league to view analytics
                  </div>
                )}
              </div>

              {/* SIDEBAR REFERENCE COLUMN */}
              <div className="lg:col-span-4 space-y-6">
                {leagueMetaData && (
                  <div className="sticky top-8">
                    <LeagueStatusCard leagueMetaData={leagueMetaData} />
                  </div>
                )}
              </div>
            </div>
          )}
        </ErrorBoundary>
      </MainLayout>
    </Protected>
  );
};

export default Dashboard;
