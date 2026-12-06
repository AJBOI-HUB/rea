import { z } from "zod";

export const usernameSchema = z
  .string()
  .trim()
  .min(3, "Username must be at least 3 characters")
  .max(50, "Username is too long")
  .regex(/^[a-zA-Z0-9_.@-]+$/, "Username contains invalid characters");

export const passwordSchema = z
  .string()
  .min(8, "Password must be at least 8 characters")
  .max(200, "Password is too long");

export const setupSchema = z.object({
  username: usernameSchema,
  password: passwordSchema,
});

export const loginSchema = z.object({
  username: z.string().trim().min(1).max(200),
  password: z.string().min(1).max(200),
});

export const contactSchema = z.object({
  name: z.string().trim().min(2, "Please enter your name").max(100),
  email: z.string().trim().email("Enter a valid email address").max(200),
  subject: z.string().trim().min(3, "Subject is too short").max(150),
  message: z.string().trim().min(10, "Message is too short").max(5000),
  website: z.string().max(0).optional(), // honeypot — must stay empty
});

export const toolPatchSchema = z.object({
  enabled: z.boolean().optional(),
  featured: z.boolean().optional(),
  featuredOrder: z.number().int().min(0).max(999).optional(),
  category: z.string().trim().min(1).max(60).optional(),
  seoTitle: z.string().trim().max(120).optional(),
  seoDescription: z.string().trim().max(300).optional(),
});

export const customToolSchema = z.object({
  name: z.string().trim().min(2).max(80),
  slug: z
    .string()
    .trim()
    .min(2)
    .max(80)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Slug must be lowercase words separated by hyphens"),
  category: z.string().trim().min(1).max(60),
  shortDescription: z.string().trim().min(10).max(200),
  externalUrl: z.string().trim().url().max(300),
  seoTitle: z.string().trim().max(120).optional(),
  seoDescription: z.string().trim().max(300).optional(),
});

export const categorySchema = z.object({
  name: z.string().trim().min(2).max(60),
  description: z.string().trim().max(300).optional(),
  icon: z.string().trim().max(40).optional(),
});

export const messagePatchSchema = z.object({
  read: z.boolean(),
});

export const analyticsSchema = z.object({
  enabled: z.boolean(),
  provider: z.enum(["ga4", "plausible", "custom"]),
  id: z.string().trim().max(100),
  customScript: z.string().max(4000),
});

const pageMetaSchema = z.object({
  title: z.string().trim().max(160),
  description: z.string().trim().max(320),
});

export const settingsSchema = z.object({
  siteName: z.string().trim().min(2).max(60).optional(),
  tagline: z.string().trim().max(120).optional(),
  description: z.string().trim().max(400).optional(),
  baseUrl: z
    .string()
    .trim()
    .max(200)
    .refine((v) => v === "" || /^https?:\/\/.+$/.test(v), "Base URL must start with http:// or https://")
    .optional(),
  contactEmail: z.string().trim().email().max(200).optional(),
  defaultCurrency: z.string().trim().max(5).optional(),
  social: z
    .object({
      twitter: z.string().trim().max(200),
      facebook: z.string().trim().max(200),
      instagram: z.string().trim().max(200),
      linkedin: z.string().trim().max(200),
    })
    .optional(),
  seo: z
    .object({
      titleTemplate: z.string().trim().max(120),
      pages: z.record(z.string(), pageMetaSchema),
    })
    .optional(),
  analytics: analyticsSchema.optional(),
});

const adSlotSchema = z.object({
  enabled: z.boolean(),
  provider: z.enum(["adsense", "custom"]),
  clientId: z.string().trim().max(100),
  slotId: z.string().trim().max(100),
  html: z.string().max(8000),
});

export const adsSchema = z.object({
  enabled: z.boolean(),
  slots: z.record(z.enum(["header", "inContent", "sidebar", "footer"]), adSlotSchema),
});

export function firstZodError(error: z.ZodError): string {
  return error.issues[0]?.message ?? "Invalid input";
}
