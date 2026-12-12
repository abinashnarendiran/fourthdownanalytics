import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Skeleton } from "./skeleton";
import { EmptyState } from "./empty-state";

describe("Skeleton", () => {
  it("is hidden from assistive tech and merges a custom class", () => {
    const { container } = render(<Skeleton className="h-4 w-20" />);
    const el = container.firstChild as HTMLElement;
    expect(el).toHaveAttribute("aria-hidden", "true");
    expect(el).toHaveClass("animate-pulse", "h-4", "w-20");
  });
});

describe("EmptyState", () => {
  it("renders a title only", () => {
    render(<EmptyState title="Nothing here" />);
    expect(screen.getByRole("heading", { name: "Nothing here" })).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("renders description, icon and an action that fires its handler", async () => {
    const onClick = vi.fn();
    const user = userEvent.setup();
    render(
      <EmptyState
        title="No data"
        description="Come back later"
        icon={<span data-testid="icon">i</span>}
        action={{ label: "Retry", onClick }}
      />,
    );

    expect(screen.getByText("Come back later")).toBeInTheDocument();
    expect(screen.getByTestId("icon")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Retry" }));
    expect(onClick).toHaveBeenCalledTimes(1);
  });
});
