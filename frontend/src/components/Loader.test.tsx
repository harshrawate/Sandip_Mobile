import { act, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ButtonSpinner, InlineLoader, PageLoader, SkeletonCard, SkeletonRows, Spinner } from "./Loader";

afterEach(() => vi.useRealTimers());

describe("Loader", () => {
  it("spinner_has_status_role_and_accessible_label", () => {
    const { rerender } = render(<Spinner />);
    expect(screen.getByRole("status")).toHaveTextContent("Loading");
    rerender(<Spinner label="Saving photos" />);
    expect(screen.getByRole("status", { name: /Saving photos/ })).toBeInTheDocument();
  });

  it("button_spinner_sets_aria_busy_and_disables", () => {
    render(
      <button disabled aria-busy="true">
        <ButtonSpinner />
        Save
      </button>,
    );
    const b = screen.getByRole("button", { name: "Save" });
    expect(b).toBeDisabled();
    expect(b).toHaveAttribute("aria-busy", "true");
    expect(b.querySelector("[aria-hidden='true']")).not.toBeNull();
  });

  it("skeleton_rows_renders_requested_count", () => {
    render(<SkeletonRows count={4} />);
    expect(screen.getAllByTestId("skeleton-row")).toHaveLength(4);
    render(<SkeletonCard />);
    expect(screen.getAllByTestId("skeleton-card")).toHaveLength(1);
  });

  it("reduced_motion_disables_animation_class", () => {
    const { container } = render(
      <>
        <Spinner />
        <SkeletonRows count={1} />
      </>,
    );
    const html = container.innerHTML;
    expect(html).toContain("motion-safe:animate-spin");
    expect(html).toContain("motion-safe:animate-shimmer");
    expect(html).not.toMatch(/(^|[\s"])animate-(spin|shimmer|pulse)/);
  });

  it("loader_appears_only_after_delay", () => {
    vi.useFakeTimers();
    const { rerender } = render(<PageLoader />);
    expect(screen.queryByRole("status")).toBeNull();
    act(() => void vi.advanceTimersByTime(100));
    expect(screen.queryByRole("status")).toBeNull();
    act(() => void vi.advanceTimersByTime(100));
    expect(screen.getByRole("status")).toBeInTheDocument();

    // finishes before 150ms: never shown
    const inline = render(<InlineLoader label="Refreshing" />);
    expect(inline.queryByText("Refreshing")).toBeNull();
    act(() => void vi.advanceTimersByTime(100));
    inline.unmount();
    act(() => void vi.advanceTimersByTime(200));
    expect(screen.queryByText("Refreshing")).toBeNull();

    // delay override
    rerender(<PageLoader delay={0} />);
    expect(screen.getByRole("status")).toBeInTheDocument();
  });
});
