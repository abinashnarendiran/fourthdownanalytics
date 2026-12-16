import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import TeamQuickViewDrawer from "./TeamQuickViewDrawer";
import { makeRankedTeam } from "@/test/fixtures";

const team = makeRankedTeam({
  rank: 3,
  teamName: "Top Dogs",
  owner: "alice",
  powerScore: 1612.4,
  pointsFor: 1500,
  actualWins: 9,
  actualLosses: 4,
  allPlayWins: 30,
  allPlayLosses: 10,
});

describe("TeamQuickViewDrawer", () => {
  it("renders nothing when closed or when no team is selected", () => {
    const { rerender } = render(<TeamQuickViewDrawer team={team} open={false} onClose={vi.fn()} />);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    rerender(<TeamQuickViewDrawer team={null} open onClose={vi.fn()} />);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("shows the team's totals, actual record, and all-play win percentage", () => {
    render(<TeamQuickViewDrawer team={team} open onClose={vi.fn()} />);

    const dialog = screen.getByRole("dialog", { name: "Quick view: Top Dogs" });
    expect(dialog).toHaveAttribute("aria-modal", "true");
    expect(screen.getByText("#3")).toBeInTheDocument();
    expect(screen.getByText("alice")).toBeInTheDocument();
    expect(screen.getByText("1612.4")).toBeInTheDocument();
    expect(screen.getByText("1500")).toBeInTheDocument();
    expect(screen.getByText("9–4")).toBeInTheDocument();
    expect(screen.getByText("30")).toBeInTheDocument();
    expect(screen.getByText("10")).toBeInTheDocument();
    expect(screen.getByText("75.0%")).toBeInTheDocument();
  });

  it("shows a dash instead of a percentage when no all-play games exist", () => {
    render(
      <TeamQuickViewDrawer
        team={makeRankedTeam({ allPlayWins: 0, allPlayLosses: 0, allPlayTies: 0, pointsFor: 0 })}
        open
        onClose={vi.fn()}
      />,
    );
    expect(screen.getByText("—%")).toBeInTheDocument();
    expect(screen.getByRole("dialog").textContent).not.toMatch(/NaN/);
  });

  it("only shows all-play ties and tied records when there are ties", () => {
    const { rerender } = render(<TeamQuickViewDrawer team={team} open onClose={vi.fn()} />);
    expect(screen.queryByText("Ties")).not.toBeInTheDocument();

    rerender(
      <TeamQuickViewDrawer
        team={makeRankedTeam({ allPlayTies: 3, actualTies: 1 })}
        open
        onClose={vi.fn()}
      />,
    );
    expect(screen.getByText("Ties")).toBeInTheDocument();
    expect(screen.getByText("8–5–1")).toBeInTheDocument();
  });

  it("lists only the badges the team has earned", () => {
    const { rerender } = render(<TeamQuickViewDrawer team={team} open onClose={vi.fn()} />);
    expect(screen.queryByText("Achievements")).not.toBeInTheDocument();

    rerender(
      <TeamQuickViewDrawer
        team={makeRankedTeam({ championship: true, lastPlace: true })}
        open
        onClose={vi.fn()}
      />,
    );
    expect(screen.getByText("Achievements")).toBeInTheDocument();
    expect(screen.getByText(/Champion/)).toBeInTheDocument();
    expect(screen.getByText(/Last Place/)).toBeInTheDocument();
    expect(screen.queryByText(/Runner-Up/)).not.toBeInTheDocument();
  });

  it("closes on Escape", async () => {
    const onClose = vi.fn();
    const user = userEvent.setup();
    render(<TeamQuickViewDrawer team={team} open onClose={onClose} />);

    await user.keyboard("{Escape}");
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("does not react to Escape while closed", async () => {
    const onClose = vi.fn();
    const user = userEvent.setup();
    render(<TeamQuickViewDrawer team={team} open={false} onClose={onClose} />);

    await user.keyboard("{Escape}");
    expect(onClose).not.toHaveBeenCalled();
  });

  it("closes from the header button, the footer button, and the backdrop", async () => {
    const onClose = vi.fn();
    const user = userEvent.setup();
    const { container } = render(<TeamQuickViewDrawer team={team} open onClose={onClose} />);

    await user.click(screen.getByRole("button", { name: "Close drawer" }));
    await user.click(screen.getByRole("button", { name: "Close" }));
    const backdrop = container.querySelector("[aria-hidden='true']") as HTMLElement;
    await user.click(backdrop);
    expect(onClose).toHaveBeenCalledTimes(3);
  });

  it("moves focus into the drawer, locks page scroll, then restores both on close", () => {
    const opener = document.createElement("button");
    document.body.appendChild(opener);
    opener.focus();

    const { rerender } = render(<TeamQuickViewDrawer team={team} open onClose={vi.fn()} />);
    expect(screen.getByRole("dialog")).toHaveFocus();
    expect(document.body.style.overflow).toBe("hidden");

    rerender(<TeamQuickViewDrawer team={team} open={false} onClose={vi.fn()} />);
    expect(opener).toHaveFocus();
    expect(document.body.style.overflow).toBe("unset");
    opener.remove();
  });

  it("removes the Escape listener after unmount", async () => {
    const onClose = vi.fn();
    const user = userEvent.setup();
    const { unmount } = render(<TeamQuickViewDrawer team={team} open onClose={onClose} />);
    unmount();

    await user.keyboard("{Escape}");
    expect(onClose).not.toHaveBeenCalled();
    expect(document.body.style.overflow).toBe("unset");
  });
});
