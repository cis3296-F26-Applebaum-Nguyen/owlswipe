import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { loginAction } from "@/app/(auth)/login/actions";
import { LoginForm } from "@/components/auth/login-form";

// The real action calls Supabase on the server; these tests only cover the form's steps.
vi.mock("@/app/(auth)/login/actions", () => ({ loginAction: vi.fn() }));
const action = vi.mocked(loginAction);

describe("LoginForm", () => {
  beforeEach(() => action.mockReset());

  it("starts by asking for a school email", () => {
    render(<LoginForm domain="temple.edu" next="/" />);
    expect(screen.getByLabelText("School email")).toHaveAttribute("placeholder", "you@temple.edu");
    expect(screen.getByRole("button", { name: "Send code" })).toBeInTheDocument();
  });

  it("shows the server's error on the email step", async () => {
    action.mockResolvedValue({ step: "email", email: "me@gmail.com", error: "Please use your school email address." });
    render(<LoginForm domain="temple.edu" next="/" />);

    fireEvent.change(screen.getByLabelText("School email"), { target: { value: "me@gmail.com" } });
    fireEvent.click(screen.getByRole("button", { name: "Send code" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Please use your school email address.");
  });

  it("moves to the code step and sends the next page along", async () => {
    action.mockResolvedValue({ step: "code", email: "tuh1@temple.edu", notice: "We sent a code to tuh1@temple.edu." });
    render(<LoginForm domain="temple.edu" next="/orders" />);

    fireEvent.change(screen.getByLabelText("School email"), { target: { value: "tuh1@temple.edu" } });
    fireEvent.click(screen.getByRole("button", { name: "Send code" }));

    expect(await screen.findByLabelText("Login code")).toHaveAttribute("autocomplete", "one-time-code");
    expect(screen.getByRole("status")).toHaveTextContent("We sent a code");
    const verifyForm = screen.getByRole("button", { name: "Sign in" }).closest("form")!;
    expect(new FormData(verifyForm).get("next")).toBe("/orders");
    expect(new FormData(verifyForm).get("email")).toBe("tuh1@temple.edu");
    await waitFor(() => expect(screen.getByRole("button", { name: "Use a different email" })).toBeEnabled());
  });
});
