import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { BrowserRouter } from "react-router-dom";
import ContactPage from "../../pages/ContactPage";
import { resetApiClientState, probeBackendHealth } from "../../lib/apiClient";

vi.mock("../../lib/tracker", () => ({
  trackInteraction: vi.fn(),
  getTrackerIds: vi.fn(() => ({ visitorToken: "test-token", sessionId: "test-session" })),
}));

vi.mock("@emailjs/browser", () => ({
  default: { send: vi.fn(() => Promise.resolve({ status: 200 })) },
  send: vi.fn(() => Promise.resolve({ status: 200 })),
}));

function makeJsonResponse(body, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { get: (k) => (k.toLowerCase() === "content-type" ? "application/json" : null) },
    text: () => Promise.resolve(typeof body === "string" ? body : JSON.stringify(body)),
    json: () => Promise.resolve(body),
  };
}

function makeHtmlResponse(html, status = 503) {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { get: (k) => (k.toLowerCase() === "content-type" ? "text/html" : null) },
    text: () => Promise.resolve(html),
    json: () => Promise.reject(new SyntaxError("Unexpected token <")),
  };
}

describe("ContactPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetApiClientState({ clearCache: true });
    if (typeof sessionStorage !== "undefined") sessionStorage.clear();
    global.fetch = vi.fn(() => Promise.resolve(makeJsonResponse({ ok: true, id: "test-id" }, 201)));
  });

  afterEach(() => {
    vi.resetModules();
  });

  const renderContactPage = () =>
    render(
      <BrowserRouter>
        <ContactPage />
      </BrowserRouter>
    );

  const fillValidForm = () => {
    fireEvent.change(screen.getByPlaceholderText(/your name/i), { target: { value: "Jane Recruiter" } });
    fireEvent.change(screen.getByPlaceholderText(/you@example.com/i), { target: { value: "jane@company.com" } });
    fireEvent.change(screen.getByPlaceholderText(/what's on your mind/i), {
      target: { value: "We would love to interview you." },
    });
  };

  it("renders contact form with all fields", () => {
    renderContactPage();
    expect(screen.getByPlaceholderText(/your name/i)).toBeInTheDocument();
    expect(screen.getByPlaceholderText(/you@example.com/i)).toBeInTheDocument();
    expect(screen.getByPlaceholderText(/what's on your mind/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /send message/i })).toBeInTheDocument();
  });

  it("shows HTML5 validation for empty required fields", () => {
    renderContactPage();
    const nameInput = screen.getByPlaceholderText(/your name/i);
    const emailInput = screen.getByPlaceholderText(/you@example.com/i);
    const messageInput = screen.getByPlaceholderText(/what's on your mind/i);

    expect(nameInput).toBeRequired();
    expect(nameInput).toHaveAttribute("minlength", "2");
    expect(emailInput).toBeRequired();
    expect(emailInput).toHaveAttribute("type", "email");
    expect(messageInput).toBeRequired();
    expect(messageInput).toHaveAttribute("minlength", "5");

    fireEvent.click(screen.getByRole("button", { name: /send message/i }));
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it("shows HTML5 validation for invalid email format", () => {
    renderContactPage();
    const emailInput = screen.getByPlaceholderText(/you@example.com/i);
    fireEvent.change(emailInput, { target: { value: "invalid-email" } });
    fireEvent.click(screen.getByRole("button", { name: /send message/i }));
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it("submits form successfully with confirmed backend { ok: true }", async () => {
    renderContactPage();
    fillValidForm();
    fireEvent.click(screen.getByRole("button", { name: /send message/i }));

    await waitFor(() => {
      expect(screen.getByText(/message received/i)).toBeInTheDocument();
    });

    expect(global.fetch).toHaveBeenCalledWith(
      "/api/contact",
      expect.objectContaining({
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: expect.stringContaining("Jane Recruiter"),
      })
    );
  });

  it.each([
    ["empty object {}", {}],
    ["null", null],
    ["array []", []],
    ["unexpected JSON", { status: "queued" }],
    ["explicit false { ok: false }", { ok: false }],
    ["empty body", ""],
  ])("never fakes success on HTTP 200 with %s", async (_label, payload) => {
    global.fetch = vi.fn(() => Promise.resolve(makeJsonResponse(payload, 200)));
    renderContactPage();
    fillValidForm();

    fireEvent.click(screen.getByRole("button", { name: /send message/i }));

    await waitFor(() => {
      expect(screen.getByRole("status")).toHaveTextContent(/not submitted/i);
    });

    expect(screen.queryByText(/message received/i)).not.toBeInTheDocument();
    expect(screen.getByPlaceholderText(/your name/i)).toHaveValue("Jane Recruiter");
    expect(screen.getByRole("region", { name: /direct email fallback/i })).toBeInTheDocument();
    expect(sessionStorage.getItem("lv_contact_draft_v1")).toContain("Jane Recruiter");
  });

  it("includes honeypot field", () => {
    renderContactPage();
    const honeypot = screen.getByTestId("honeypot-website");
    expect(honeypot).toBeInTheDocument();
    expect(honeypot).toHaveAttribute("aria-hidden", "true");
    expect(honeypot).toHaveClass("hidden");
  });

  it("tracks form submission on success", async () => {
    const { trackInteraction } = await import("../../lib/tracker");
    renderContactPage();
    fillValidForm();
    fireEvent.click(screen.getByRole("button", { name: /send message/i }));

    await waitFor(() => {
      expect(screen.getByText(/message received/i)).toBeInTheDocument();
    });

    await waitFor(() => {
      expect(trackInteraction).toHaveBeenCalledWith(
        "contact_submit",
        "/contact",
        expect.objectContaining({ inquiryType: "General" })
      );
    });
  });

  it("shows loading state during submission and prevents duplicate submits", async () => {
    global.fetch = vi.fn(
      () => new Promise((resolve) => setTimeout(() => resolve(makeJsonResponse({ ok: true, id: "test-id" }, 201)), 120))
    );
    renderContactPage();
    fillValidForm();

    const submitButton = screen.getByRole("button", { name: /send message/i });
    fireEvent.click(submitButton);
    fireEvent.click(submitButton);

    expect(screen.getByRole("button", { name: /sending/i })).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByText(/message received/i)).toBeInTheDocument();
    });
    expect(global.fetch).toHaveBeenCalledTimes(1);
  });

  it("preserves form values, shows mailto/Gmail/copy fallback during downtime", async () => {
    global.fetch = vi.fn(() => Promise.reject(new TypeError("Failed to fetch")));
    const writeText = vi.fn(() => Promise.resolve());
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });

    renderContactPage();
    fillValidForm();
    fireEvent.click(screen.getByRole("button", { name: /send message/i }));

    await waitFor(() => {
      expect(screen.getByRole("region", { name: /direct email fallback/i })).toBeInTheDocument();
    });

    expect(screen.queryByText(/message received/i)).not.toBeInTheDocument();
    expect(screen.getByPlaceholderText(/your name/i)).toHaveValue("Jane Recruiter");
    expect(screen.getByPlaceholderText(/you@example.com/i)).toHaveValue("jane@company.com");
    expect(screen.getByPlaceholderText(/what's on your mind/i)).toHaveValue("We would love to interview you.");

    const mailtoLink = screen.getByRole("link", { name: /open email app/i });
    const href = mailtoLink.getAttribute("href");
    expect(href).toContain("mailto:lv001490@gmail.com");
    expect(href).not.toContain("+");
    expect(decodeURIComponent(href)).toContain("We would love to interview you.");

    fireEvent.click(screen.getByRole("button", { name: /copy message/i }));
    await waitFor(() => {
      expect(writeText).toHaveBeenCalledWith(expect.stringContaining("We would love to interview you."));
    });
  });

  it("never fakes success on HTTP 200 Render suspension HTML and does not auto-submit on recovery", async () => {
    global.fetch = vi.fn(() =>
      Promise.resolve(makeHtmlResponse("<html><body>This service has been suspended.</body></html>", 200))
    );
    renderContactPage();
    fillValidForm();

    fireEvent.click(screen.getByRole("button", { name: /send message/i }));
    await waitFor(() => {
      expect(screen.getByText(/temporarily unavailable/i)).toBeInTheDocument();
    });
    expect(screen.queryByText(/message received/i)).not.toBeInTheDocument();
    expect(global.fetch).toHaveBeenCalledTimes(1);

    global.fetch = vi.fn(() => Promise.resolve(makeJsonResponse({ ok: true })));
    await probeBackendHealth();

    await waitFor(() => {
      expect(screen.getByText(/connection restored/i)).toBeInTheDocument();
    });
    // Must NOT automatically replay/submit the contact POST on recovery
    expect(global.fetch).toHaveBeenCalledTimes(1);
    expect(global.fetch).toHaveBeenCalledWith("/api/health", expect.anything());
  });
});
