import { describe, expect, it } from "vitest";

import { getAllowedEmailDomains, isAllowedEmail, normalizeEmail, parseAllowedDomains } from "@/lib/auth/email-domains";
import { authErrorMessage, notSchoolEmailMessage } from "@/lib/auth/login-errors";
import { requiresSignIn, safeNextPath } from "@/lib/auth/routes";

const temple = ["temple.edu"];

describe("parseAllowedDomains", () => {
  it("reads a comma-separated list", () => {
    expect(parseAllowedDomains(" temple.edu, @Example.EDU ,")).toEqual(["temple.edu", "example.edu"]);
  });

  it("refuses to run without any domains", () => {
    expect(() => parseAllowedDomains(undefined)).toThrow("ALLOWED_EMAIL_DOMAINS");
    expect(() => parseAllowedDomains(" , ")).toThrow("ALLOWED_EMAIL_DOMAINS");
  });
});

describe("normalizeEmail", () => {
  it("trims and lowercases", () => {
    expect(normalizeEmail(" Max@Temple.EDU ")).toBe("max@temple.edu");
  });

  it("rejects things that aren't emails", () => {
    for (const value of ["", "temple.edu", "max@", "a@b@temple.edu", "max temple@temple.edu"]) {
      expect(normalizeEmail(value)).toBeUndefined();
    }
  });
});

describe("isAllowedEmail", () => {
  it("accepts school emails in any case", () => {
    expect(isAllowedEmail("tuh12345@temple.edu", temple)).toBe(true);
    expect(isAllowedEmail("TUH12345@Temple.Edu", temple)).toBe(true);
  });

  it("rejects other domains, subdomains and look-alikes", () => {
    for (const email of [
      "someone@gmail.com",
      "x@students.temple.edu",
      "x@nottemple.edu",
      "x@temple.edu.example.com",
      "temple.edu@gmail.com",
      null,
      undefined,
    ]) {
      expect(isAllowedEmail(email, temple)).toBe(false);
    }
  });
});

describe("testing wildcard", () => {
  it("lets any real email address sign in", () => {
    expect(isAllowedEmail("someone@tempmail.dev", ["*"])).toBe(true);
    expect(isAllowedEmail("not an email", ["*"])).toBe(false);
  });

  it("is refused in production", () => {
    expect(getAllowedEmailDomains({ ALLOWED_EMAIL_DOMAINS: "*", NODE_ENV: "development" })).toEqual(["*"]);
    expect(() => getAllowedEmailDomains({ ALLOWED_EMAIL_DOMAINS: "*", NODE_ENV: "production" })).toThrow(
      "local testing only",
    );
  });
});

describe("requiresSignIn", () => {
  it("protects personal and selling pages", () => {
    for (const path of ["/orders", "/balance", "/listings/new", "/listings/new/wingstop", "/checkout/abc"]) {
      expect(requiresSignIn(path)).toBe(true);
    }
  });

  it("keeps home, the marketplace and login public", () => {
    for (const path of ["/", "/marketplace", "/marketplace/wingstop", "/login", "/ordersx", "/checkouts"]) {
      expect(requiresSignIn(path)).toBe(false);
    }
  });
});

describe("safeNextPath", () => {
  it("keeps paths on this site", () => {
    expect(safeNextPath("/orders")).toBe("/orders");
    expect(safeNextPath("/checkout/abc?pickup=13:15")).toBe("/checkout/abc?pickup=13:15");
  });

  it("falls back to home for anything else", () => {
    for (const value of [undefined, "", "https://evil.example", "//evil.example", "/\\evil.example", "/login", 5]) {
      expect(safeNextPath(value)).toBe("/");
    }
  });
});

describe("authErrorMessage", () => {
  it("explains wrong or expired codes", () => {
    expect(authErrorMessage({ code: "otp_expired", status: 403 }, temple)).toContain("wrong or has expired");
  });

  it("explains rate limits", () => {
    expect(authErrorMessage({ code: "over_email_send_rate_limit", status: 429 }, temple)).toContain("Too many");
  });

  it("treats a rejected signup as a non-school email", () => {
    expect(authErrorMessage({ status: 403 }, temple)).toBe(notSchoolEmailMessage(temple));
    expect(notSchoolEmailMessage(temple)).toBe("Please use your school email address (@temple.edu).");
  });

  it("points to the signup hook when testing with any email", () => {
    expect(authErrorMessage({ status: 403 }, ["*"])).toContain("Before User Created hook");
  });

  it("has a fallback", () => {
    expect(authErrorMessage({ status: 500 }, temple)).toContain("Something went wrong");
  });
});
