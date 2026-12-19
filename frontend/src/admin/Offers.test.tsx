import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { api, ApiError } from "../api/client";
import { AuthContext } from "../auth/AuthContext";
import { Offers } from "./Offers";
import type { AdminOffer } from "./OfferForm";

vi.mock("../api/client", async (orig) => ({
  ...(await orig<typeof import("../api/client")>()),
  api: { get: vi.fn(), getPage: vi.fn(), post: vi.fn(), patch: vi.fn(), del: vi.fn() },
}));

function Page({ role = "admin" }: { role?: "admin" | "employee" }) {
  return (
    <AuthContext.Provider value={{ user: { id: 1, name: "B", email: "b@x.com", role, is_active: true }, loading: false, login: async () => {}, logout: () => {} }}>
      <Offers />
    </AuthContext.Provider>
  );
}

const mk = (id: number, over: Partial<AdminOffer> = {}): AdminOffer => ({
  id, title: `Offer ${id}`, image_url: `/uploads/${id}.webp`, link_url: null, starts_on: null, ends_on: null,
  is_active: true, sort_order: id, created_at: "2026-12-19T00:00:00Z", ...over,
});
const rows = [mk(1), mk(2, { is_active: false, starts_on: "2026-12-20", ends_on: "2026-12-31" }), mk(3)];

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(api.getPage).mockResolvedValue({ items: rows, total: 3 } as never);
  vi.spyOn(window, "confirm").mockReturnValue(true);
});

describe("Offers admin", () => {
  it("lists_offers_with_thumbnail_status_and_dates", async () => {
    render(<Page />);
    expect(await screen.findByText("Offer 1")).toBeInTheDocument();
    expect(screen.getAllByText("Always")).toHaveLength(2);
    expect(screen.getByText("2026-12-20 to 2026-12-31")).toBeInTheDocument();
    expect(screen.getByText("Off")).toBeInTheDocument();
    expect(screen.getByText("Showing 3 of 3")).toBeInTheDocument();
    expect(api.getPage).toHaveBeenCalledWith("/api/admin/offers?limit=20&offset=0");
  });

  it("shows_skeleton_while_loading", () => {
    vi.mocked(api.getPage).mockReturnValue(new Promise(() => {}) as never);
    render(<Page />);
    expect(screen.getAllByTestId("skeleton-row").length).toBeGreaterThan(0);
  });

  it("toggle_patches_and_shows_busy", async () => {
    let done!: (v: unknown) => void;
    vi.mocked(api.patch).mockReturnValue(new Promise((r) => { done = r; }) as never);
    render(<Page />);
    await screen.findByText("Offer 1");
    fireEvent.click(screen.getByRole("button", { name: "Turn off Offer 1" }));
    expect(api.patch).toHaveBeenCalledWith("/api/admin/offers/1", { is_active: false });
    expect(screen.getByRole("button", { name: "Turn off Offer 1" })).toHaveAttribute("aria-busy", "true");
    expect(screen.getByRole("button", { name: "Edit Offer 2" })).toBeDisabled();
    done(mk(1, { is_active: false }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Turn on Offer 1" })).toBeInTheDocument());
  });

  it("move_buttons_post_and_reload_first_up_and_last_down_disabled", async () => {
    vi.mocked(api.post).mockResolvedValue(undefined as never);
    render(<Page />);
    await screen.findByText("Offer 1");
    expect(screen.getByRole("button", { name: "Move Offer 1 up" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Move Offer 3 down" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Move Offer 2 up" }));
    await waitFor(() => expect(api.post).toHaveBeenCalledWith("/api/admin/offers/2/move", { direction: "up" }));
    await waitFor(() => expect(api.getPage).toHaveBeenCalledTimes(2));
  });

  it("delete_is_admin_only_and_confirms", async () => {
    vi.mocked(api.del).mockResolvedValue(undefined as never);
    const { unmount } = render(<Page role="employee" />);
    await screen.findByText("Offer 1");
    expect(screen.queryByRole("button", { name: /Delete/ })).toBeNull();
    unmount();
    render(<Page />);
    await screen.findByText("Offer 1");
    vi.mocked(window.confirm).mockReturnValueOnce(false);
    fireEvent.click(screen.getByRole("button", { name: "Delete Offer 1" }));
    expect(api.del).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Delete Offer 1" }));
    await waitFor(() => expect(api.del).toHaveBeenCalledWith("/api/admin/offers/1"));
    await waitFor(() => expect(screen.queryByText("Offer 1")).toBeNull());
  });

  it("shows_server_error_text", async () => {
    vi.mocked(api.patch).mockRejectedValue(new ApiError(422, "Nope"));
    render(<Page />);
    await screen.findByText("Offer 1");
    fireEvent.click(screen.getByRole("button", { name: "Turn off Offer 1" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Nope");
  });

  it("title_input_limited_to_80_and_image_failure_says_changes_saved", async () => {
    vi.mocked(api.patch).mockResolvedValue(mk(1) as never);
    vi.mocked(api.post).mockRejectedValue(new ApiError(422, "File is not a valid image"));
    render(<Page />);
    await screen.findByText("Offer 1");
    fireEvent.click(screen.getByRole("button", { name: "Edit Offer 1" }));
    expect(screen.getByLabelText("Title")).toHaveAttribute("maxlength", "80");
    fireEvent.change(screen.getByLabelText("Banner image"), { target: { files: [new File(["x"], "a.png", { type: "image/png" })] } });
    fireEvent.click(screen.getByRole("button", { name: "Save offer" }));
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("other changes were saved");
    expect(alert).toHaveTextContent("File is not a valid image");
  });

  it("empty_state", async () => {
    vi.mocked(api.getPage).mockResolvedValue({ items: [], total: 0 } as never);
    render(<Page />);
    expect(await screen.findByText("No offers yet.")).toBeInTheDocument();
  });

  it("add_offer_posts_multipart_with_validation", async () => {
    vi.mocked(api.post).mockResolvedValue(mk(9) as never);
    render(<Page />);
    await screen.findByText("Offer 1");
    fireEvent.click(screen.getByRole("button", { name: "Add offer" }));
    fireEvent.click(screen.getByRole("button", { name: "Save offer" }));
    expect(screen.getByText("Title is required.")).toBeInTheDocument();
    expect(screen.getByText("Choose an image.")).toBeInTheDocument();
    expect(api.post).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText("Title"), { target: { value: "Big sale" } });
    fireEvent.change(screen.getByLabelText("Link (optional)"), { target: { value: "javascript:x" } });
    fireEvent.change(screen.getByLabelText("Banner image"), { target: { files: [new File(["x"], "a.png", { type: "image/png" })] } });
    fireEvent.click(screen.getByRole("button", { name: "Save offer" }));
    expect(screen.getByText(/Use a path like/)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Link (optional)"), { target: { value: "/c/mobiles" } });
    fireEvent.change(screen.getByLabelText("Starts on (optional)"), { target: { value: "2026-12-20" } });
    fireEvent.change(screen.getByLabelText("Ends on (optional)"), { target: { value: "2026-12-10" } });
    fireEvent.click(screen.getByRole("button", { name: "Save offer" }));
    expect(screen.getByText(/End date must not/)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Ends on (optional)"), { target: { value: "2026-12-31" } });
    fireEvent.click(screen.getByRole("button", { name: "Save offer" }));
    await waitFor(() => expect(api.post).toHaveBeenCalled());
    const [path, fd] = vi.mocked(api.post).mock.calls[0] as [string, FormData];
    expect(path).toBe("/api/admin/offers");
    expect(fd.get("title")).toBe("Big sale");
    expect(fd.get("link_url")).toBe("/c/mobiles");
    expect(fd.get("is_active")).toBe("true");
    expect((fd.get("file") as File).name).toBe("a.png");
    expect(await screen.findByRole("heading", { name: "Offers" })).toBeInTheDocument();
  });

  it("edit_patches_and_form_shows_server_error_and_busy", async () => {
    let fail!: (e: unknown) => void;
    vi.mocked(api.patch).mockReturnValue(new Promise((_, r) => { fail = r; }) as never);
    render(<Page />);
    await screen.findByText("Offer 1");
    fireEvent.click(screen.getByRole("button", { name: "Edit Offer 2" }));
    expect(screen.getByLabelText("Title")).toHaveValue("Offer 2");
    expect(screen.getByAltText("Offer preview")).toHaveAttribute("src", "/uploads/2.webp");
    fireEvent.change(screen.getByLabelText("Title"), { target: { value: "Renamed" } });
    fireEvent.click(screen.getByRole("button", { name: "Save offer" }));
    expect(screen.getByRole("button", { name: /Saving/ })).toBeDisabled();
    expect(api.patch).toHaveBeenCalledWith("/api/admin/offers/2", expect.objectContaining({ title: "Renamed", starts_on: "2026-12-20", is_active: false }));
    fail(new ApiError(422, "link_url: Invalid link"));
    const alert = await within(document.body).findByRole("alert");
    expect(alert).toHaveTextContent("Invalid link");
    expect(screen.getByRole("button", { name: "Save offer" })).not.toBeDisabled();
  });
});
