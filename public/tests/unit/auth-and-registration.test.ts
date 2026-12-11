import { describe, expect, it } from "vitest";
import { subYears } from "date-fns";
import { NextRequest } from "next/server";
import { registerSchema } from "@/lib/validations";
import { evaluatePasswordStrength } from "@/components/auth/PasswordStrengthInput";
import { proxy } from "@/proxy";

describe("Phase 2 authentication, safeguarding & route protection", () => {
  const dobForAge = (age: number) =>
    subYears(new Date(), age).toISOString().slice(0, 10);

  const basePayload = {
    firstName: "Aline",
    lastName: "Uwase",
    email: "aline.new@demo.songa.test",
    countryCode: "+250",
    phoneNumber: "788123456",
    country: "Rwanda",
    password: "StrongPassword!2027",
    confirmPassword: "StrongPassword!2027",
    acceptPrivacyAndTerms: true,
    newsletterOptIn: false,
  };

  it("blocks under-15 registration", () => {
    const res = registerSchema.safeParse({
      ...basePayload,
      dateOfBirth: dobForAge(13),
    });
    expect(res.success).toBe(false);
  });

  it("requires parent/guardian consent for ages 15-17", () => {
    const missingGuardian = registerSchema.safeParse({
      ...basePayload,
      dateOfBirth: dobForAge(16),
    });
    expect(missingGuardian.success).toBe(false);

    const withGuardian = registerSchema.safeParse({
      ...basePayload,
      dateOfBirth: dobForAge(16),
      guardian: {
        guardianName: "Marie Uwase",
        relationship: "Mother",
        guardianPhone: "+250788999000",
        consentGiven: true,
      },
    });
    expect(withGuardian.success).toBe(true);
  });

  it("validates Rwandan phone format and allows 18-35 and 36+", () => {
    const badPhone = registerSchema.safeParse({
      ...basePayload,
      dateOfBirth: dobForAge(20),
      phoneNumber: "688123456",
    });
    expect(badPhone.success).toBe(false);

    const validAdult = registerSchema.safeParse({
      ...basePayload,
      dateOfBirth: dobForAge(22),
    });
    expect(validAdult.success).toBe(true);

    const validOver35 = registerSchema.safeParse({
      ...basePayload,
      dateOfBirth: dobForAge(38),
    });
    expect(validOver35.success).toBe(true);
  });

  it("evaluates password strength levels accurately", () => {
    expect(evaluatePasswordStrength("abc").label).toBe("Weak");
    expect(evaluatePasswordStrength("Abcdef12").label).toBe("Moderate");
    expect(evaluatePasswordStrength("SongaDemo!2027").label).toBe("Strong");
  });

  it("redirects unauthenticated, wrong-role, and already-logged-in requests in proxy", () => {
    const unauthReq = new NextRequest("http://localhost:3000/applicant");
    const unauthRes = proxy(unauthReq);
    expect(unauthRes.headers.get("location")).toContain("/login?next=%2Fapplicant");

    const wrongRoleReq = new NextRequest("http://localhost:3000/admin", {
      headers: { cookie: "songa_demo_role=applicant" },
    });
    const wrongRoleRes = proxy(wrongRoleReq);
    expect(wrongRoleRes.headers.get("location")).toContain("/access-denied");

    const loginWhileAuthedReq = new NextRequest("http://localhost:3000/login", {
      headers: { cookie: "songa_demo_role=mentor" },
    });
    const loginWhileAuthedRes = proxy(loginWhileAuthedReq);
    expect(loginWhileAuthedRes.headers.get("location")).toContain("/mentor");
  });
});
