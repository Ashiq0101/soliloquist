import { z } from "zod";

// The 11 standard stages identified from the corpus
export const STAGES = [
  "Initial Inquiry",
  "Requirements Gathering",
  "Scope Definition",
  "Price Negotiation",
  "Custom Offer",
  "Order Requirements",
  "Progress Update",
  "Issue Fixing",
  "Final Review",
  "Delivery",
  "Post-Delivery"
] as const;

export type Stage = (typeof STAGES)[number];

// Generation API request schema
export const GenerationRequestSchema = z.object({
  topic: z.string().min(1).max(500).optional(),
  buyerBudget: z.number().positive().optional(),
  finalPrice: z.number().positive().optional(),
  sellerOpeningQuote: z.number().positive().optional(),
  days: z.number().int().positive().optional(),
  format: z.string().default("default"),
  extras: z
    .object({
      buyerType: z.string().optional(),
      buyerPersonality: z.string().optional(),
      sellerStyle: z.string().optional(),
      length: z.enum(["short", "medium", "long"]).optional(),
      extraNotes: z.string().max(1000).optional(),
    })
    .optional()
    .default({}),
  messages: z
    .array(
      z.object({
        role: z.enum(["user", "assistant", "system"]),
        content: z.string(),
      })
    )
    .optional()
    .default([]),
});

export type GenerationRequest = z.infer<typeof GenerationRequestSchema>;

// Metadata sidecar schema for corpus files (01.json to 25.json)
export const SidecarMetadataSchema = z.object({
  topic: z.string(),
  category: z.string(),
  buyer_budget: z.number().nonnegative(),
  final_price: z.number().positive(),
  delivery_days: z.number().int().positive(),
  buyer_type: z.string(),
  outcome: z.enum(["accepted", "negotiated", "lost", "ghosted"]),
  number_of_stages: z.number().int().min(1).max(11),
});

export type SidecarMetadata = z.infer<typeof SidecarMetadataSchema>;

// Facts block schema pinned at top of prompt
export const FactsBlockSchema = z.object({
  topic: z.string(),
  buyerBudget: z.number(),
  finalPrice: z.number(),
  deliveryDays: z.number(),
  deliverables: z.array(z.string()),
});

export type FactsBlock = z.infer<typeof FactsBlockSchema>;
