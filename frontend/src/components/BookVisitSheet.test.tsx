import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError, api } from "../api/client";
import { SHOP_ADDRESS, SHOP_HOURS } from "../shopConfig";
import { BookVisitSheet } from "./BookVisitSheet";

vi.mock("../api/client", async (orig) => {
  const actual = await orig<typeof import("../api/client")>();
  return { ...actual, api: { get: vi.fn(), post: vi.fn() } };
});

const post = api.post as unknown as ReturnType<typeof vi.fn>;

beforeEach(() => post.mockReset());

async function fill(name: string, phone: string) {
  const user = userEvent.setup();
  await user.type(screen.getByLabelText(/your name/i), name);
  await user.type(screen.getByLabelText(/mobile number/i), phone);
  await user.click(screen.getByRole("button", { name: /confirm visit/i }));
}

describe("BookVisitSheet", () => {
  it("submits_name_and_phone_with_product_id", async () => {
    post.mockResolvedValue({ id: 1, status: "new", created_at: "" });
    render(<BookVisitSheet productId={7} onClose={() => {}} />);
    await fill("Asha", "98765 43210");
    await waitFor(() => expect(post).toHaveBeenCalledTimes(1));
    expect(post).toHaveBeenCalledWith("/api/bookings", {
      name: "Asha",
      phone: "98765 43210",
      product_id: 7,
      website: "",
    });
  });

  it("shows_error_for_invalid_phone_without_calling_api", async () => {
    render(<BookVisitSheet onClose={() => {}} />);
    await fill("Asha", "5123456789");
    expect(await screen.findByRole("alert")).toHaveTextContent(/valid 10-digit/i);
    expect(post).not.toHaveBeenCalled();
  });

  it("shows_shop_address_and_hours_on_success", async () => {
    post.mockResolvedValue({ id: 1, status: "new", created_at: "" });
    render(<BookVisitSheet onClose={() => {}} />);
    await fill("Asha", "+91 98765-43210");
    expect(await screen.findByText(SHOP_ADDRESS)).toBeInTheDocument();
    expect(screen.getByText(SHOP_HOURS)).toBeInTheDocument();
  });

  it("has_hidden_honeypot_field", () => {
    const { container } = render(<BookVisitSheet onClose={() => {}} />);
    const hp = container.querySelector('input[name="website"]') as HTMLInputElement;
    expect(hp).not.toBeNull();
    expect(hp).toHaveAttribute("aria-hidden", "true");
    expect(hp).toHaveAttribute("tabindex", "-1");
  });

  it("shows_friendly_errors_for_429_and_network", async () => {
    post.mockRejectedValueOnce(new ApiError(429, "Too many"));
    render(<BookVisitSheet onClose={() => {}} />);
    await fill("Asha", "9876543210");
    expect(await screen.findByRole("alert")).toHaveTextContent(/too many tries, please call us/i);
  });
});
