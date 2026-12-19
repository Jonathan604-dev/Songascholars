import { z } from "zod";
import { brandConfig } from "@/lib/config/brand.config";
import { calculateAge, countWords } from "@/lib/utils/formatters";

export const passwordSchema = z
  .string()
  .min(10, "Password must be at least 10 characters.")
  .regex(/[A-Z]/, "Password must include at least one uppercase letter.")
  .regex(/[a-z]/, "Password must include at least one lowercase letter.")
  .regex(/[0-9]/, "Password must include at least one number.")
  .regex(/[^A-Za-z0-9]/, "Password must include at least one special character.");

export const loginSchema = z.object({
  email: z.string().trim().email("Enter a valid email address."),
  password: z.string().min(1, "Enter your password."),
  rememberMe: z.boolean().optional().default(false),
});

export const guardianConsentSchema = z.object({
  guardianName: z
    .string()
    .trim()
    .min(2, "Guardian full name is required.")
    .max(80, "Guardian name is too long."),
  relationship: z.string().trim().min(2, "Relationship is required."),
  guardianPhone: z
    .string()
    .trim()
    .min(7, "Guardian phone number is required."),
  guardianEmail: z
    .string()
    .trim()
    .email("Enter a valid guardian email.")
    .optional()
    .or(z.literal("")),
  consentGiven: z.boolean().refine((v) => v === true, {
    message:
      "Parent or guardian consent confirmation is required for ages 15–17.",
  }),
});

export const registerSchema = z
  .object({
    firstName: z
      .string()
      .trim()
      .min(2, "First name must be at least 2 characters.")
      .max(50, "First name must be 50 characters or fewer."),
    lastName: z
      .string()
      .trim()
      .min(2, "Last name must be at least 2 characters.")
      .max(50, "Last name must be 50 characters or fewer."),
    email: z.string().trim().email("Enter a valid email address."),
    countryCode: z.string().default(brandConfig.defaultCountryCode),
    phoneNumber: z.string().trim().min(6, "Enter a valid phone number."),
    country: z.string().min(1, "Please select a country."),
    dateOfBirth: z.string().min(1, "Date of birth is required."),
    password: passwordSchema,
    confirmPassword: z.string(),
    guardian: guardianConsentSchema.optional(),
    acceptPrivacyAndTerms: z.boolean().refine((v) => v === true, {
      message: "You must accept the Privacy Notice and Terms of Use.",
    }),
    newsletterOptIn: z.boolean().optional().default(false),
  })
  .superRefine((data, ctx) => {
    if (data.password !== data.confirmPassword) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["confirmPassword"],
        message: "Passwords do not match.",
      });
    }

    if (data.countryCode === "+250") {
      const normalized = data.phoneNumber.replace(/\s+/g, "");
      if (!/^7\d{8}$/.test(normalized)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["phoneNumber"],
          message:
            "Rwandan phone numbers must be 9 digits starting with 7 (e.g. 788123456).",
        });
      }
    }

    const age = calculateAge(data.dateOfBirth);
    if (age === null) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["dateOfBirth"],
        message: "Enter a valid date of birth.",
      });
      return;
    }

    if (age < brandConfig.ageRange.min) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["dateOfBirth"],
        message: `Songa programs serve young people aged 15–35. If you have questions, please contact ${brandConfig.email}.`,
      });
    }

    if (age >= brandConfig.ageRange.min && age <= brandConfig.ageRange.minorUpperBound) {
      if (!data.guardian || !data.guardian.consentGiven) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["guardian", "consentGiven"],
          message:
            "Applicants aged 15–17 must provide parent or guardian consent.",
        });
      }
    }
  });

export const contactSchema = z.object({
  name: z.string().trim().min(2, "Please enter your name."),
  email: z.string().trim().email("Enter a valid email address."),
  phone: z.string().trim().optional(),
  topic: z.enum([
    "General",
    "Programs",
    "Partnership",
    "Volunteering",
    "Media",
    "Stories",
    "Scrunchies Order",
  ]),
  subject: z.string().trim().min(3, "Please enter a subject."),
  message: z
    .string()
    .trim()
    .min(10, "Please write at least 10 characters.")
    .max(2000, "Message is too long."),
  consent: z.boolean().refine((v) => v === true, {
    message: "Please confirm you understand this demo stores messages locally.",
  }),
});

export const newsletterSchema = z.object({
  email: z.string().trim().email("Enter a valid email address."),
  consent: z.boolean().refine((v) => v === true, {
    message: "Please tick the box to opt in to Songa updates.",
  }),
});

export const eventRegistrationSchema = z.object({
  name: z.string().trim().min(2, "Please enter your full name."),
  email: z.string().trim().email("Enter a valid email address."),
  phone: z.string().trim().optional(),
  consent: z.boolean().refine((v) => v === true, {
    message: "Please confirm your registration details.",
  }),
});

export const motivationWordSchema = z
  .string()
  .trim()
  .refine((val) => {
    const words = countWords(val);
    return words >= 150 && words <= 500;
  }, "Response must be between 150 and 500 words.");

export const scrunchiesEnquirySchema = z.object({
  name: z.string().trim().min(2, "Please enter your name."),
  phone: z.string().trim().min(7, "Please enter your phone number."),
  email: z.string().trim().email("Enter a valid email address."),
  items: z
    .array(
      z.object({
        productId: z.string(),
        quantity: z.number().int().min(1).max(100),
      })
    )
    .min(1, "Select at least one scrunchie."),
  notes: z.string().trim().optional(),
});
