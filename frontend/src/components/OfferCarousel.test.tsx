import { act, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "../api/client";
import { OfferCarousel } from "./OfferCarousel";

vi.mock("../api/client", async (orig) => ({
  ...(await orig<typeof import("../api/client")>()),
  api: { get: vi.fn() },
}));

const offers = [
  { id: 1, title: "Diwali sale", image_url: "/uploads/a.webp", link_url: "/p/phone-x" },
  { id: 2, title: "Cover offer", image_url: "/uploads/b.webp", link_url: "https://example.com/x" },
  { id: 3, title: "No link", image_url: "/uploads/c.webp", link_url: null },
];

async function setup(data: unknown = offers) {
  vi.mocked(api.get).mockResolvedValue(data as never);
  render(<MemoryRouter><OfferCarousel /></MemoryRouter>);
  await act(async () => {});
}
const track = () => screen.getByTestId("offer-track");
const at = (i: number) => expect(track().style.transform).toBe(`translateX(-${i * 100}%)`);
const tick = (ms: number) => act(() => { vi.advanceTimersByTime(ms); });

beforeEach(() => {
  vi.useFakeTimers();
  vi.resetAllMocks();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("OfferCarousel", () => {
  it("shows_skeleton_while_loading", () => {
    vi.mocked(api.get).mockReturnValue(new Promise(() => {}) as never);
    render(<MemoryRouter><OfferCarousel /></MemoryRouter>);
    expect(screen.getByTestId("offer-skeleton").className).toContain("aspect-[16/7]");
  });

  it("renders_slides_with_lazy_images_except_first", async () => {
    await setup();
    const imgs = screen.getAllByRole("img", { hidden: true });
    expect(imgs.map((i) => i.getAttribute("loading"))).toEqual(["eager", "lazy", "lazy"]);
    expect(screen.getByRole("region", { name: "Offers" })).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: /Go to offer/ })).toHaveLength(3);
  });

  it("dots_have_44px_hit_area", async () => {
    await setup();
    for (const d of screen.getAllByRole("button", { name: /Go to offer/ })) {
      expect(d.className).toContain("h-11");
      expect(d.className).toContain("w-11");
    }
  });

  it("hides_when_empty_or_error", async () => {
    await setup([]);
    expect(screen.queryByRole("region")).toBeNull();
    expect(screen.queryByTestId("offer-skeleton")).toBeNull();
  });

  it("hides_on_fetch_error", async () => {
    vi.mocked(api.get).mockRejectedValue(new Error("x"));
    const { container } = render(<MemoryRouter><OfferCarousel /></MemoryRouter>);
    await act(async () => {});
    expect(container).toBeEmptyDOMElement();
  });

  it("autoplay_advances_every_4s_and_wraps", async () => {
    await setup();
    at(0);
    tick(3999);
    at(0);
    tick(1);
    at(1);
    tick(4000);
    at(2);
    tick(4000);
    at(0);
  });

  it("single_offer_has_no_controls_or_autoplay", async () => {
    await setup([offers[0]]);
    expect(screen.queryByRole("button")).toBeNull();
    tick(10000);
    at(0);
  });

  it("pauses_on_hover_and_resumes", async () => {
    await setup();
    const region = screen.getByRole("region", { name: "Offers" });
    fireEvent.pointerEnter(region, { pointerType: "mouse" });
    tick(9000);
    at(0);
    fireEvent.pointerLeave(region, { pointerType: "mouse" });
    tick(4000);
    at(1);
  });

  it("touch_pointer_enter_does_not_pause_autoplay", async () => {
    await setup();
    fireEvent.pointerEnter(screen.getByRole("region", { name: "Offers" }), { pointerType: "touch" });
    tick(4000);
    at(1);
  });

  it("click_after_swipe_is_suppressed_but_plain_tap_follows_link", async () => {
    await setup();
    const box = track().parentElement!;
    const link = screen.getByRole("link", { name: /Cover offer/, hidden: true }); // plain <a>, no router handler
    fireEvent.touchStart(box, { touches: [{ clientX: 200 }] });
    fireEvent.touchEnd(box, { changedTouches: [{ clientX: 100 }] });
    expect(fireEvent.click(link)).toBe(false); // default prevented
    fireEvent.touchStart(box, { touches: [{ clientX: 100 }] });
    fireEvent.touchEnd(box, { changedTouches: [{ clientX: 105 }] });
    expect(fireEvent.click(link)).toBe(true);
  });

  it("unsafe_link_urls_render_no_link", async () => {
    await setup([
      { id: 1, title: "Bad", image_url: "/u/a.webp", link_url: "javascript:alert(1)" },
      { id: 2, title: "Bad2", image_url: "/u/b.webp", link_url: "//evil.com" },
    ]);
    expect(screen.queryAllByRole("link", { hidden: true })).toHaveLength(0);
  });

  it("pauses_on_touch", async () => {
    await setup();
    const box = track().parentElement!;
    fireEvent.touchStart(box, { touches: [{ clientX: 100 }] });
    tick(9000);
    at(0);
    fireEvent.touchEnd(box, { changedTouches: [{ clientX: 100 }] });
    tick(4000);
    at(1);
  });

  it("pauses_on_keyboard_focus", async () => {
    await setup();
    const dot = screen.getByRole("button", { name: "Go to offer 2" });
    vi.spyOn(dot, "matches").mockReturnValue(true);
    fireEvent.focus(dot);
    tick(9000);
    at(0);
    fireEvent.blur(dot);
    tick(4000);
    at(1);
  });

  it("pauses_when_tab_hidden", async () => {
    await setup();
    Object.defineProperty(document, "hidden", { configurable: true, value: true });
    act(() => { document.dispatchEvent(new Event("visibilitychange")); });
    tick(9000);
    at(0);
    Object.defineProperty(document, "hidden", { configurable: true, value: false });
    act(() => { document.dispatchEvent(new Event("visibilitychange")); });
    tick(4000);
    at(1);
  });

  it("swipe_left_goes_next_right_goes_prev", async () => {
    await setup();
    const box = track().parentElement!;
    fireEvent.touchStart(box, { touches: [{ clientX: 200 }] });
    fireEvent.touchEnd(box, { changedTouches: [{ clientX: 100 }] });
    at(1);
    fireEvent.touchStart(box, { touches: [{ clientX: 100 }] });
    fireEvent.touchEnd(box, { changedTouches: [{ clientX: 200 }] });
    at(0);
    // tiny movement is a tap, not a swipe
    fireEvent.touchStart(box, { touches: [{ clientX: 100 }] });
    fireEvent.touchEnd(box, { changedTouches: [{ clientX: 110 }] });
    at(0);
    // swipe back from the first wraps to the last
    fireEvent.touchStart(box, { touches: [{ clientX: 100 }] });
    fireEvent.touchEnd(box, { changedTouches: [{ clientX: 200 }] });
    at(2);
  });

  it("arrows_and_dots_navigate", async () => {
    await setup();
    fireEvent.click(screen.getByRole("button", { name: "Next offer" }));
    at(1);
    fireEvent.click(screen.getByRole("button", { name: "Previous offer" }));
    at(0);
    fireEvent.click(screen.getByRole("button", { name: "Go to offer 3" }));
    at(2);
    expect(screen.getByRole("button", { name: "Go to offer 3" })).toHaveAttribute("aria-current", "true");
    expect(screen.getByRole("button", { name: "Next offer" }).className).toContain("md:flex");
  });

  it("slides_link_internal_external_or_nothing", async () => {
    await setup();
    const internal = screen.getByRole("link", { name: /Diwali sale/, hidden: true });
    expect(internal).toHaveAttribute("href", "/p/phone-x");
    expect(internal).not.toHaveAttribute("target");
    const ext = screen.getByRole("link", { name: /Cover offer/, hidden: true });
    expect(ext).toHaveAttribute("href", "https://example.com/x");
    expect(ext).toHaveAttribute("target", "_blank");
    expect(ext.getAttribute("rel")).toContain("noopener");
    expect(screen.getAllByRole("link", { hidden: true })).toHaveLength(2);
    // off-screen slide links are not tabbable
    expect(ext).toHaveAttribute("tabindex", "-1");
    expect(internal).not.toHaveAttribute("tabindex");
  });

  it("reduced_motion_disables_autoplay", async () => {
    vi.stubGlobal("matchMedia", (q: string) => ({ matches: q.includes("reduce"), addEventListener() {}, removeEventListener() {} }));
    await setup();
    tick(20000);
    at(0);
    fireEvent.click(screen.getByRole("button", { name: "Next offer" }));
    at(1);
  });
});
