import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import ViewToggle from "./ViewToggle";
import InfoTip, { METRIC_INFO } from "./InfoTip";
import HowItsCalculated from "./HowItsCalculated";
import RankProgressionChart from "./RankProgressionChart";

describe("ViewToggle", () => {
  it("marks the active view as pressed", () => {
    const { rerender } = render(<ViewToggle view="season" onViewChange={vi.fn()} />);
    expect(screen.getByRole("button", { name: "Season Rankings" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "Playoff Seeding" })).toHaveAttribute("aria-pressed", "false");

    rerender(<ViewToggle view="playoff" onViewChange={vi.fn()} />);
    expect(screen.getByRole("button", { name: "Playoff Seeding" })).toHaveAttribute("aria-pressed", "true");
  });

  it("reports the view the user picks", async () => {
    const onViewChange = vi.fn();
    const user = userEvent.setup();
    render(<ViewToggle view="season" onViewChange={onViewChange} />);

    await user.click(screen.getByRole("button", { name: "Playoff Seeding" }));
    expect(onViewChange).toHaveBeenCalledWith("playoff");
    await user.click(screen.getByRole("button", { name: "Season Rankings" }));
    expect(onViewChange).toHaveBeenLastCalledWith("season");
  });

  it("disables playoff seeding when no playoff spots are configured", () => {
    render(
      <ViewToggle
        view="season"
        onViewChange={vi.fn()}
        playoffTeams={0}
      />,
    );

    expect(screen.getByRole("button", { name: "Playoff Seeding" })).toBeDisabled();
  });
});

describe("InfoTip", () => {
  it("exposes an accessible button and the explanation text", () => {
    render(<InfoTip label="Power Score" text="Explains the score" />);
    expect(screen.getByRole("button", { name: "About Power Score" })).toBeInTheDocument();
    expect(screen.getByRole("tooltip")).toHaveTextContent("Explains the score");
  });

  it("aligns the popover according to the align prop", () => {
    const { rerender } = render(<InfoTip label="X" text="t" align="left" />);
    expect(screen.getByRole("tooltip")).toHaveClass("left-0");
    rerender(<InfoTip label="X" text="t" align="right" />);
    expect(screen.getByRole("tooltip")).toHaveClass("right-0");
    rerender(<InfoTip label="X" text="t" />);
    expect(screen.getByRole("tooltip")).toHaveClass("left-1/2");
  });

  it("does not bubble clicks to a clickable parent", async () => {
    const parentClick = vi.fn();
    const user = userEvent.setup();
    render(
      <div onClick={parentClick}>
        <InfoTip label="Trend" text="t" />
      </div>,
    );
    await user.click(screen.getByRole("button", { name: "About Trend" }));
    expect(parentClick).not.toHaveBeenCalled();
  });

  it("describes the real server formula for the Power Score", () => {
    expect(METRIC_INFO.powerScore).toMatch(/total points \+ 5 per win/i);
    expect(METRIC_INFO.powerScore).toMatch(/\+50/);
    expect(METRIC_INFO.powerScore).toMatch(/30/);
  });
});

describe("HowItsCalculated", () => {
  it("explains the formula, badge bonuses, records, tie-breaks and seeding", () => {
    render(<HowItsCalculated />);

    expect(screen.getByText("How Power Scores Are Calculated")).toBeInTheDocument();
    expect(screen.getByText(/Total Points \+ \(5 × Wins\) \+ Badge Bonuses/)).toBeInTheDocument();
    expect(screen.getByText(/Champion: \+50/)).toBeInTheDocument();
    expect(screen.getByText(/Runner-Up: \+20/)).toBeInTheDocument();
    expect(screen.getByText(/Last Place: −30/)).toBeInTheDocument();
    expect(screen.getByText("Records")).toBeInTheDocument();
    expect(screen.getByText("Tie-Breaking")).toBeInTheDocument();
    expect(screen.getByText("Playoff Seeding")).toBeInTheDocument();
  });

  it("is collapsed by default and can be opened", async () => {
    const user = userEvent.setup();
    const { container } = render(<HowItsCalculated />);
    const details = container.querySelector("details") as HTMLDetailsElement;
    expect(details.open).toBe(false);

    await user.click(screen.getByText("How Power Scores Are Calculated"));
    expect(details.open).toBe(true);
  });
});

describe("RankProgressionChart", () => {
  const progression = [
    { week: 1, teams: [{ rosterId: 1, rank: 1 }, { rosterId: 2, rank: 2 }] },
    { week: 2, teams: [{ rosterId: 1, rank: 2 }, { rosterId: 2, rank: 1 }] },
  ];

  it("shows a message instead of a chart when there is no weekly data", () => {
    render(<RankProgressionChart progression={[]} />);
    expect(screen.getByText("No weekly progression data available")).toBeInTheDocument();
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
  });

  it("draws one line per team with week labels and an accessible description", () => {
    const { container } = render(<RankProgressionChart progression={progression} />);

    expect(screen.getByRole("img", { name: "Rank progression over 2 weeks" })).toBeInTheDocument();
    expect(container.querySelectorAll("path")).toHaveLength(2);
    expect(screen.getByText("W1")).toBeInTheDocument();
    expect(screen.getByText("W2")).toBeInTheDocument();
  });

  it("emphasizes the selected team and explains it in a caption", () => {
    const { container } = render(<RankProgressionChart progression={progression} teamId={2} />);
    const widths = Array.from(container.querySelectorAll("path")).map((p) =>
      p.getAttribute("stroke-width"),
    );
    expect(widths.sort()).toEqual(["2", "3"]);
    expect(screen.getByText(/Rank progression for weeks 1–2/)).toBeInTheDocument();
  });

  it("renders a single week without dividing by zero", () => {
    const { container } = render(<RankProgressionChart progression={[progression[0]]} />);
    expect(container.innerHTML).not.toMatch(/NaN|Infinity/);
  });
});
