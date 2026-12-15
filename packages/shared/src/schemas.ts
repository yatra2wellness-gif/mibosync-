import { z } from 'zod';
import { WELLNESS_CATEGORIES, WELLNESS_LEVELS } from './plans';

export const signupSchema = z.object({
  fullName: z.string().min(2).max(120),
  email: z.string().email(),
  phone: z.string().min(8).max(20),
  password: z.string().min(6).max(128).optional().default('mibosync123'),
  role: z.enum(['MEMBER', 'COACH', 'ADMIN']),
  goals: z.array(z.enum(WELLNESS_CATEGORIES)).optional().default(['YOGA']),
  level: z.enum(WELLNESS_LEVELS).optional().default('ALL_LEVELS'),
});

export const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

export const coachApplicationSchema = z.object({
  specialties: z.array(z.enum(WELLNESS_CATEGORIES)).min(1),
  certificationsSummary: z.string().min(3).max(300),
  experienceYears: z.string().min(1).max(40),
  certDocUrl: z.string().min(3),
  kycDocUrl: z.string().min(3),
  payoutUpi: z.string().min(3).max(100),
});

export const adminReviewDecisionSchema = z.object({
  note: z.string().max(500).optional(),
});

export const createSessionSchema = z.object({
  title: z.string().min(3).max(140),
  category: z.enum(WELLNESS_CATEGORIES),
  level: z.enum(WELLNESS_LEVELS).default('ALL_LEVELS'),
  equipment: z.string().min(1).max(120).default('Yoga Mat & Water'),
  description: z.string().min(5).max(1000),
  startsAt: z.string().datetime(),
  durationMins: z.number().int().min(15).max(180).default(45),
  seatCapacity: z.number().int().min(2).max(500).default(25),
  priceInr: z.number().int().min(0).max(50000).default(299),
  passEligible: z.boolean().default(true),
  liveCue: z.string().max(200).optional(),
});

export const bookSessionSchema = z.object({
  mode: z.enum(['MEMBERSHIP', 'PACK_CREDIT', 'DROP_IN', 'FREE']),
  paymentMethod: z.string().optional().default('UPI'),
});

export const startSubscriptionSchema = z.object({
  planId: z.string().min(3),
  paymentMethod: z.enum(['UPI_AUTOPAY', 'CARD', 'STRIPE']).default('UPI_AUTOPAY'),
});

export const packCheckoutSchema = z.object({
  planId: z.string().min(3),
  paymentMethod: z.enum(['UPI', 'CARD', 'STRIPE']).default('UPI'),
});

export const roomMessageSchema = z.object({
  type: z.enum(['CHAT', 'QUESTION', 'COACH_NOTE']).default('CHAT'),
  body: z.string().min(1).max(500),
});

export const attendanceOverrideSchema = z.object({
  status: z.enum(['PRESENT', 'LATE', 'ABSENT']),
});

export type SignupInput = z.infer<typeof signupSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type CoachApplicationInput = z.infer<typeof coachApplicationSchema>;
export type CreateSessionInput = z.infer<typeof createSessionSchema>;
export type BookSessionInput = z.infer<typeof bookSessionSchema>;
