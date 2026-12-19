import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "../api/client";
import { Bookings } from "./Bookings";

vi.mock("../api/client", async (orig) => ({
  ...(await orig<typeof import("../api/client")>()),
  api: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), del: vi.fn() },
}));

const booking = {
  id: 3, product_id: 9, name: "Ravi", phone: "9876543210", status: "new", note: "",
  created_at: "2026-12-19T10:00:00Z",
};

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(api.get).mockImplementation(async (p: string) =>
    (p.startsWith("/api/admin/products") ? [{ id: 9, name: "Galaxy" }] : [booking]) as never);
});

describe("Bookings", () => {
  it("changes_status_and_saves_note", async () => {
    vi.mocked(api.patch).mockResolvedValue({ ...booking, status: "contacted", note: "called" });
    render(<Bookings />);
    await screen.findByText("Ravi");
    expect(await screen.findByText("Galaxy")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Status for Ravi"), { target: { value: "contacted" } });
    fireEvent.change(screen.getByLabelText("Note for Ravi"), { target: { value: "called" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() =>
      expect(api.patch).toHaveBeenCalledWith("/api/admin/bookings/3", { status: "contacted", note: "called" }));
    expect(await screen.findByText("Saved.")).toBeInTheDocument();
  });

  it("phone_is_tap_to_call_link", async () => {
    render(<Bookings />);
    const a = await screen.findByRole("link", { name: "9876543210" });
    expect(a).toHaveAttribute("href", "tel:9876543210");
  });

  it("filters_by_status", async () => {
    render(<Bookings />);
    await screen.findByText("Ravi");
    fireEvent.click(screen.getByRole("button", { name: "Visited" }));
    await waitFor(() => expect(api.get).toHaveBeenCalledWith("/api/admin/bookings?status=visited"));
  });
});
