import { describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse, delay } from "msw";
import PowerRankingsPage from "./page";
import { renderWithProviders } from "@/test/renderWithProviders";
import { apiUrl, server } from "@/test/server";
import { makeLeague, makeRanking } from "@/test/fixtures";

const league = makeLeague({ id: "db-1", leagueId: "sl-1", leagueName: "Gridiron Gods", seasonYear: 2024 });

const inSeasonStatus = { seasonYear: 2024, currentWeek: 5, leagueStatus: "in_season", seasonFinished: false };
const completeStatus = { seasonYear: 2024, currentWeek: 18, leagueStatus: "complete", seasonFinished: true };
const preDraftStatus = { seasonYear: 2025, currentWeek: null, leagueStatus: "pre_draft", seasonFinished: false };

const rankings = [
  makeRanking({ rosterId: 1, teamName: "Top Dogs", owner: "alice", powerScore: 300, totalPoints: 900, actualWins: 3, expectedWins: 3, trend: "▲", rankChange: 2 }),
  makeRanking({ rosterId: 2, teamName: "Middle Men", owner: "bob", powerScore: 250, totalPoints: 1200, actualWins: 2, expectedWins: 2, trend: "▼", rankChange: -1 }),
  makeRanking({ rosterId: 3, teamName: "Late Bloomers", owner: "cara", powerScore: 200, totalPoints: 800, actualWins: 1, expectedWins: 1, trend: "—", rankChange: 0 }),
  makeRanking({ rosterId: 4, teamName: "Bottom Feeders", owner: "dan", powerScore: 100, totalPoints: 700, actualWins: 0, expectedWins: 0, trend: "—", rankChange: 0 }),
];

interface ApiOptions {
  leagues?: unknown[];
  status?: Record<string, unknown>;
  league?: Record<string, unknown> | ((week: number) => Record<string, unknown>);
  rankingsError?: string;
  rankingsDelayMs?: number | ((week: number) => number);
  onRankings?: (body: { id: string; week: number }) => void;
}

function mockPowerRankingsApi({
  leagues = [league],
  status = inSeasonStatus,
  league: leagueBody = { powerRankings: rankings },
  rankingsError,
  rankingsDelayMs = 0,
  onRankings,
}: ApiOptions = {}) {
  server.use(
    http.get(apiUrl("leagues/getUserLeagues"), () => HttpResponse.json({ leagues })),
    http.get(apiUrl("sleeper/getSleeperLeagueStatus/:id"), () => HttpResponse.json(status)),
    http.post(apiUrl("sleeper/getSleeperPowerRankingsSeasonData"), async ({ request }) => {
      const body = (await request.json()) as { id: string; week: number };
      onRankings?.(body);
      const delayMs = typeof rankingsDelayMs === "function"
        ? rankingsDelayMs(body.week)
        : rankingsDelayMs;
      if (delayMs) await delay(delayMs);
      if (rankingsError) return HttpResponse.json({ message: rankingsError }, { status: 500 });
      const resolved = typeof leagueBody === "function" ? leagueBody(body.week) : leagueBody;
      return HttpResponse.json({ status: String(status.leagueStatus), league: resolved });
    }),
  );
}

const tableRows = () =>
  Array.from(screen.getByRole("table").querySelectorAll<HTMLElement>("tbody tr"));

describe("Power rankings page", () => {
  it("shows the connect prompt and requests no rankings when the user has no leagues", async () => {
    const onRankings = vi.fn();
    mockPowerRankingsApi({ leagues: [], onRankings });

    renderWithProviders(<PowerRankingsPage />);

    expect(await screen.findByText("Connect a league to view power rankings")).toBeInTheDocument();
    expect(onRankings).not.toHaveBeenCalled();
  });

  it("shows a loading state while rankings are being fetched", async () => {
    mockPowerRankingsApi({ rankingsDelayMs: 200 });

    renderWithProviders(<PowerRankingsPage />);

    expect(await screen.findByText("Fetching Rankings")).toBeInTheDocument();
    expect(await screen.findByRole("table")).toBeInTheDocument();
    expect(screen.queryByText("Fetching Rankings")).not.toBeInTheDocument();
  });

  it("requests the current week for the league and lists every team ranked 1 to N", async () => {
    const onRankings = vi.fn();
    mockPowerRankingsApi({ onRankings });

    renderWithProviders(<PowerRankingsPage />);

    await screen.findByRole("table");
    expect(onRankings).toHaveBeenCalledWith({ id: "db-1", week: 5 });

    const rows = tableRows();
    expect(rows).toHaveLength(4);
    expect(within(rows[0]).getByText("#1")).toBeInTheDocument();
    expect(within(rows[0]).getByText("Top Dogs")).toBeInTheDocument();
    expect(within(rows[3]).getByText("#4")).toBeInTheDocument();
    expect(within(rows[3]).getByText("Bottom Feeders")).toBeInTheDocument();
  });

  it("orders teams by Power Score even if the API returns them out of order", async () => {
    mockPowerRankingsApi({ league: { powerRankings: [...rankings].reverse() } });

    renderWithProviders(<PowerRankingsPage />);

    await screen.findByRole("table");
    expect(tableRows().map((row) => within(row).getByText(/^#\d$/).textContent)).toEqual(["#1", "#2", "#3", "#4"]);
    expect(within(tableRows()[0]).getByText("Top Dogs")).toBeInTheDocument();
  });

  it("derives actual record and all-play record and shows the API trend", async () => {
    mockPowerRankingsApi();

    renderWithProviders(<PowerRankingsPage />);

    await screen.findByRole("table");
    const [top, middle, , bottom] = tableRows();
    expect(within(top).getByText("3–0")).toBeInTheDocument();
    expect(within(top).getByText("9–0")).toBeInTheDocument();
    expect(within(top).getByText("▲ 2")).toBeInTheDocument();
    expect(within(middle).getByText("2–1")).toBeInTheDocument();
    expect(within(middle).getByText("6–3")).toBeInTheDocument();
    expect(within(middle).getByText("▼ 1")).toBeInTheDocument();
    expect(within(bottom).getByText("0–3")).toBeInTheDocument();
    expect(within(bottom).getByText("0–9")).toBeInTheDocument();
  });

  it("renders a completed season's final rankings and the week selector", async () => {
    mockPowerRankingsApi({
      status: completeStatus,
      league: { finalPowerRankings: rankings },
    });

    renderWithProviders(<PowerRankingsPage />);

    await screen.findByRole("table");
    expect(tableRows()).toHaveLength(4);
    expect(screen.getByLabelText("Select Week")).toHaveValue("18");
  });

  it("requests the chosen week and shows that week's data when the week changes", async () => {
    const onRankings = vi.fn();
    mockPowerRankingsApi({
      onRankings,
      league: (week) => ({
        powerRankings: [
          makeRanking({ rosterId: 1, teamName: week === 5 ? "Week Five Leaders" : "Week Three Leaders", powerScore: 10 }),
        ],
      }),
    });
    const user = userEvent.setup();

    renderWithProviders(<PowerRankingsPage />);
    expect(await screen.findByText("Week Five Leaders")).toBeInTheDocument();

    await waitFor(() => expect(screen.getByLabelText("Select Week")).toBeEnabled());
    await user.selectOptions(screen.getByLabelText("Select Week"), "3");

    expect(await screen.findByText("Week Three Leaders")).toBeInTheDocument();
    expect(screen.queryByText("Week Five Leaders")).not.toBeInTheDocument();
    expect(onRankings).toHaveBeenLastCalledWith({ id: "db-1", week: 3 });
  });

  it("ignores an older rankings response after the selected week changes", async () => {
    mockPowerRankingsApi({
      rankingsDelayMs: (week) => (week === 5 ? 300 : 0),
      league: (week) => ({
        powerRankings: [
          makeRanking({
            rosterId: 1,
            teamName: week === 5 ? "Slow Week Five Leaders" : "Fast Week Three Leaders",
            powerScore: 10,
          }),
        ],
      }),
    });
    const user = userEvent.setup();

    renderWithProviders(<PowerRankingsPage />);
    await waitFor(() => expect(screen.getByLabelText("Select Week")).toBeEnabled());
    await user.selectOptions(screen.getByLabelText("Select Week"), "3");

    expect(await screen.findByText("Fast Week Three Leaders")).toBeInTheDocument();
    await delay(350);
    expect(screen.getByText("Fast Week Three Leaders")).toBeInTheDocument();
    expect(screen.queryByText("Slow Week Five Leaders")).not.toBeInTheDocument();
  });

  it("explains that stats are not available for a pre-draft league without requesting rankings", async () => {
    const onRankings = vi.fn();
    mockPowerRankingsApi({ status: preDraftStatus, onRankings });

    renderWithProviders(<PowerRankingsPage />);

    expect(await screen.findByText("Weekly stats are not available yet")).toBeInTheDocument();
    expect(onRankings).not.toHaveBeenCalled();
  });

  it("shows an empty state when the league has no ranking data", async () => {
    mockPowerRankingsApi({ league: { powerRankings: [] } });

    renderWithProviders(<PowerRankingsPage />);

    expect(await screen.findByText("No ranking data available")).toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
  });

  it("shows an error alert when the rankings request fails", async () => {
    mockPowerRankingsApi({ rankingsError: "boom" });

    renderWithProviders(<PowerRankingsPage />);

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Unable to load power rankings");
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
  });

  it("shows the same teams in season view and reorders them by record in playoff view", async () => {
    mockPowerRankingsApi({
      league: {
        playoffTeams: 2,
        powerRankings: [
          makeRanking({ rosterId: 1, teamName: "Points Kings", powerScore: 500, totalPoints: 2000, actualWins: 2, expectedWins: 4 }),
          makeRanking({ rosterId: 2, teamName: "Record Holders", powerScore: 100, totalPoints: 900, actualWins: 6, expectedWins: 1 }),
        ],
      },
    });
    const user = userEvent.setup();

    renderWithProviders(<PowerRankingsPage />);
    await screen.findByRole("table");
    expect(within(tableRows()[0]).getByText("Points Kings")).toBeInTheDocument();
    expect(screen.queryByText("Playoffs")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Playoff Seeding" }));

    expect(within(tableRows()[0]).getByText("Record Holders")).toBeInTheDocument();
    expect(within(screen.getByRole("table")).getByRole("columnheader", { name: /^Seed/ })).toBeInTheDocument();
    expect(screen.getAllByText("Playoffs").length).toBeGreaterThan(0);

    await user.click(screen.getByRole("button", { name: "Season Rankings" }));
    expect(within(tableRows()[0]).getByText("Points Kings")).toBeInTheDocument();
  });

  it("marks only the league's configured number of playoff seeds", async () => {
    mockPowerRankingsApi({
      league: {
        playoffTeams: 1,
        powerRankings: [
          makeRanking({ rosterId: 1, teamName: "Top Seed", powerScore: 500, totalPoints: 2000, actualWins: 5, expectedWins: 4 }),
          makeRanking({ rosterId: 2, teamName: "Bubble Team", powerScore: 100, totalPoints: 900, actualWins: 1, expectedWins: 1 }),
        ],
      },
    });
    const user = userEvent.setup();

    renderWithProviders(<PowerRankingsPage />);
    await screen.findByRole("table");
    await user.click(screen.getByRole("button", { name: "Playoff Seeding" }));

    const seededRows = tableRows().filter((row) => within(row).queryByText("Playoffs"));
    expect(seededRows).toHaveLength(1);
    expect(within(seededRows[0]).getByText("Top Seed")).toBeInTheDocument();
  });

  it("disables playoff seeding when the league has zero playoff spots", async () => {
    mockPowerRankingsApi({
      league: {
        playoffTeams: 0,
        powerRankings: rankings,
      },
    });

    renderWithProviders(<PowerRankingsPage />);
    await screen.findByRole("table");

    expect(screen.getByRole("button", { name: "Season Rankings" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "Playoff Seeding" })).toBeDisabled();
  });

  it("opens the quick-view drawer for a team and closes it with Escape", async () => {
    mockPowerRankingsApi();
    const user = userEvent.setup();

    renderWithProviders(<PowerRankingsPage />);
    await screen.findByRole("table");

    await user.click(tableRows()[1]);
    const dialog = await screen.findByRole("dialog", { name: "Quick view: Middle Men" });
    expect(within(dialog).getByText("bob")).toBeInTheDocument();

    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("includes the inline calculation explanation", async () => {
    mockPowerRankingsApi();

    renderWithProviders(<PowerRankingsPage />);

    await screen.findByRole("table");
    expect(screen.getByText("How Power Scores Are Calculated")).toBeInTheDocument();
  });
});
