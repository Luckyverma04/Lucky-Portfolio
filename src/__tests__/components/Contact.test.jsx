import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { BrowserRouter } from "react-router-dom";
import ContactPage from "../../pages/ContactPage";

// Mock tracker
vi.mock("../../lib/tracker", () => ({
  trackInteraction: vi.fn(),
  getTrackerIds: vi.fn(() => ({ visitorToken: "test-token", sessionId: "test-session" })),
}));

// Mock EmailJS
vi.mock("@emailjs/browser", () => ({
  send: vi.fn(() => Promise.resolve({ status: 200 })),
}));

describe("ContactPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    global.fetch = vi.fn(() => Promise.resolve({ ok: true, json: () => Promise.resolve({ ok: true, id: "test-id" }) }));
  });

  afterEach(() => {
    vi.resetModules();
  });

  const renderContactPage = () => {
    return render(
      <BrowserRouter>
        <ContactPage />
      </BrowserRouter>
    );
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
    
    // Check that required fields have HTML5 validation attributes
    const nameInput = screen.getByPlaceholderText(/your name/i);
    const emailInput = screen.getByPlaceholderText(/you@example.com/i);
    const messageInput = screen.getByPlaceholderText(/what's on your mind/i);
    
    expect(nameInput).toBeRequired();
    expect(nameInput).toHaveAttribute("minlength", "2");
    expect(emailInput).toBeRequired();
    expect(emailInput).toHaveAttribute("type", "email");
    expect(messageInput).toBeRequired();
    expect(messageInput).toHaveAttribute("minlength", "5");
    
    // Form should not submit with empty required fields (HTML5 validation)
    const submitButton = screen.getByRole("button", { name: /send message/i });
    fireEvent.click(submitButton);
    
    // In happy-dom, HTML5 validation prevents form submission
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it("shows HTML5 validation for invalid email format", async () => {
    renderContactPage();
    
    const emailInput = screen.getByPlaceholderText(/you@example.com/i);
    fireEvent.change(emailInput, { target: { value: "invalid-email" } });
    
    // Check that the email input has HTML5 validation
    expect(emailInput).toHaveAttribute("type", "email");
    expect(emailInput).toBeRequired();
    
    // The form should not submit with invalid email (HTML5 validation)
    const submitButton = screen.getByRole("button", { name: /send message/i });
    fireEvent.click(submitButton);
    
    // Form validation should prevent submission
    // In happy-dom, we can check that fetch wasn't called
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it("submits form successfully with valid data", async () => {
    renderContactPage();
    
    fireEvent.change(screen.getByPlaceholderText(/your name/i), { target: { value: "John Doe" } });
    fireEvent.change(screen.getByPlaceholderText(/you@example.com/i), { target: { value: "john@example.com" } });
    fireEvent.change(screen.getByPlaceholderText(/what's on your mind/i), { target: { value: "Hello, this is a test message." } });
    
    const submitButton = screen.getByRole("button", { name: /send message/i });
    fireEvent.click(submitButton);
    
    await waitFor(() => {
      expect(screen.getByText(/message received/i)).toBeInTheDocument();
    });
    
    expect(global.fetch).toHaveBeenCalledWith(
      "/api/contact",
      expect.objectContaining({
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: expect.stringContaining("John Doe"),
      })
    );
  });

  it("includes honeypot field", () => {
    renderContactPage();
    
    // Honeypot field should exist but be hidden (aria-hidden="true" and class="hidden")
    const honeypot = screen.getByTestId("honeypot-website");
    expect(honeypot).toBeInTheDocument();
    expect(honeypot).toHaveAttribute("aria-hidden", "true");
    expect(honeypot).toHaveClass("hidden");
  });

  it("tracks form submission on success", async () => {
    const { trackInteraction } = await import("../../lib/tracker");
    
    renderContactPage();
    
    fireEvent.change(screen.getByPlaceholderText(/your name/i), { target: { value: "John Doe" } });
    fireEvent.change(screen.getByPlaceholderText(/you@example.com/i), { target: { value: "john@example.com" } });
    fireEvent.change(screen.getByPlaceholderText(/what's on your mind/i), { target: { value: "Hello, this is a test message." } });
    
    const submitButton = screen.getByRole("button", { name: /send message/i });
    fireEvent.click(submitButton);
    
    // Wait for success message
    await waitFor(() => {
      expect(screen.getByText(/message received/i)).toBeInTheDocument();
    });
    
    // trackInteraction should be called after successful submission
    await waitFor(() => {
      expect(trackInteraction).toHaveBeenCalledWith(
        "contact_submit",
        "/contact",
        expect.objectContaining({
          inquiryType: "General",
        })
      );
    });
  });

  it("shows loading state during submission", async () => {
    // Slow down the fetch
    global.fetch = vi.fn(() => new Promise(resolve => setTimeout(() => resolve({ ok: true, json: () => Promise.resolve({ ok: true, id: "test-id" }) }), 100)));
    
    renderContactPage();
    
    fireEvent.change(screen.getByPlaceholderText(/your name/i), { target: { value: "John Doe" } });
    fireEvent.change(screen.getByPlaceholderText(/you@example.com/i), { target: { value: "john@example.com" } });
    fireEvent.change(screen.getByPlaceholderText(/what's on your mind/i), { target: { value: "Hello, this is a test message." } });
    
    const submitButton = screen.getByRole("button", { name: /send message/i });
    fireEvent.click(submitButton);
    
    expect(screen.getByRole("button", { name: /sending/i })).toBeInTheDocument();
    
    await waitFor(() => {
      expect(screen.getByText(/message received/i)).toBeInTheDocument();
    });
  });
});