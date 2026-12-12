import { describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import StandingsTable from "./StandingsTable";
import { makeRankedTeam } from "@/test/fixtures";

const teams = [
  makeRankedTeam({
    rosterId: 1,
    rank: 1,
    teamName: "Top Dogs",
    owner: "alice",
    powerScore: 1612.4,
    pointsFor: 1500,
    actualWins: 9,
    actualLosses: 4,
    allPlayWins: 40,
    allPlayLosses: 8,
    trend: "▲",
    rankChange: 2,
  }),
  makeRankedTeam({
    rosterId: 2,
    rank: 2,
    teamName: "Middle Men",
    owner: "bob",
    powerScore: 1400,
    pointsFor: 1300,
    actualWins: 7.5,
    actualLosses: 5.5,
    allPlayWins: 24,
    allPlayLosses: 24,
    trend: "▼",
    rankChange: -1,
  }),
  makeRankedTeam({
    rosterId: 3,
    rank: 3,
    teamName: "Bottom Feeders",
    owner: "cara",
    powerScore: 0,
    pointsFor: 0,
    actualWins: 0,
    actualLosses: 13,
    allPlayWins: 0,
    allPlayLosses: 0,
    trend: "—",
    rankChange: 0,
  }),
];

const bodyRows = (): HTMLElement[] =>
  Array.from(screen.getByRole("table").querySelectorAll<HTMLElement>("tbody tr"));

describe("StandingsTable", () => {
  it("renders nothing when there are no teams", () => {
    const { container } = render(<StandingsTable teams={[]} onRowClick={vi.fn()} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("shows every team from 1 to N with manager, power score, points and records", () => {
    render(<StandingsTable teams={teams} onRowClick={vi.fn()} />);

    const rows = bodyRows();
    expect(rows).toHaveLength(3);

    const first = within(rows[0]);
    expect(first.getByText("#1")).toBeInTheDocument();
    expect(first.getByText("Top Dogs")).toBeInTheDocument();
    expect(first.getByText("alice")).toBeInTheDocument();
    expect(first.getByText("1612.4")).toBeInTheDocument();
    expect(first.getByText("1500")).toBeInTheDocument();
    expect(first.getByText("9–4")).toBeInTheDocument();
    expect(first.getByText("40–8")).toBeInTheDocument();

    expect(within(rows[1]).getByText("7.5–5.5")).toBeInTheDocument();
    expect(within(rows[2]).getByText("#3")).toBeInTheDocument();
  });

  it("renders a zero-score team with zero records instead of NaN", () => {
    render(<StandingsTable teams={[teams[2]]} onRowClick={vi.fn()} />);
    const row = bodyRows()[0];
    expect(within(row).getByText("0.0")).toBeInTheDocument();
    expect(within(row).getByText("0–13")).toBeInTheDocument();
    expect(within(row).getByText("0–0")).toBeInTheDocument();
    expect(row.textContent).not.toMatch(/NaN|Infinity/);
  });

  it("includes the column headers", () => {
    render(<StandingsTable teams={teams} onRowClick={vi.fn()} />);
    const table = screen.getByRole("table");
    ["Rank", "Team", "Manager", "Power Score", "Record", "All-Play", "Points For", "Trend"].forEach(
      (header) => {
        expect(
          within(table).getByRole("columnheader", { name: new RegExp(`^${header}`) }),
        ).toBeInTheDocument();
      },
    );
  });

  it("shows trend arrows with the size of the move and a dash when unchanged", () => {
    render(<StandingsTable teams={teams} onRowClick={vi.fn()} />);
    const rows = bodyRows();
    expect(within(rows[0]).getByText("▲ 2")).toHaveClass("text-green-600");
    expect(within(rows[1]).getByText("▼ 1")).toHaveClass("text-red-600");
    expect(within(rows[2]).getByText("—")).toBeInTheDocument();
  });

  it("shows no trend when the arrow is set but the rank did not change", () => {
    render(
      <StandingsTable
        teams={[makeRankedTeam({ trend: "▲", rankChange: 0 })]}
        onRowClick={vi.fn()}
      />,
    );
    const row = bodyRows()[0];
    expect(within(row).queryByText(/▲/)).not.toBeInTheDocument();
  });

  it("labels the first column Seed and badges only playoff teams in playoff view", () => {
    render(<StandingsTable teams={teams} onRowClick={vi.fn()} playoffSeeds={2} />);
    const table = screen.getByRole("table");
    expect(within(table).getByRole("columnheader", { name: /^Seed/ })).toBeInTheDocument();
    expect(within(table).queryByRole("columnheader", { name: /^Rank/ })).not.toBeInTheDocument();
    expect(within(table).getAllByText("Playoffs")).toHaveLength(2);
  });

  it("shows no playoff badges in the season view", () => {
    render(<StandingsTable teams={teams} onRowClick={vi.fn()} />);
    expect(screen.queryByText("Playoffs")).not.toBeInTheDocument();
  });

  it("calls onRowClick with the roster id on click and on Enter", async () => {
    const onRowClick = vi.fn();
    const user = userEvent.setup();
    render(<StandingsTable teams={teams} onRowClick={onRowClick} />);
    const rows = bodyRows();

    await user.click(rows[1]);
    expect(onRowClick).toHaveBeenLastCalledWith(2);

    rows[2].focus();
    await user.keyboard("{Enter}");
    expect(onRowClick).toHaveBeenLastCalledWith(3);
  });

  it("does not open a team when an info icon is clicked", async () => {
    const onRowClick = vi.fn();
    const user = userEvent.setup();
    render(<StandingsTable teams={teams} onRowClick={onRowClick} />);

    await user.click(within(screen.getByRole("table")).getByRole("button", { name: "About Power Score" }));
    expect(onRowClick).not.toHaveBeenCalled();
  });

  it("explains each column through an info tooltip", () => {
    render(<StandingsTable teams={teams} onRowClick={vi.fn()} />);
    const table = screen.getByRole("table");
    ["Rank", "Team", "Manager", "Power Score", "Record", "All-Play", "Points For", "Trend"].forEach(
      (label) => {
        expect(within(table).getByRole("button", { name: `About ${label}` })).toBeInTheDocument();
      },
    );
    expect(within(table).getAllByRole("tooltip").length).toBeGreaterThanOrEqual(8);
  });
});
