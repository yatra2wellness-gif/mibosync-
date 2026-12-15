export const APP_NAME = 'MIBOSYNC';
export const APP_TAGLINE = 'Get in Sync With Yourself';

export const WELLNESS_CATEGORIES = [
  'YOGA',
  'ZUMBA',
  'PILATES',
  'MEDITATION',
  'MOBILITY',
] as const;
export type WellnessCategory = (typeof WELLNESS_CATEGORIES)[number];

export const WELLNESS_LEVELS = [
  'BEGINNER',
  'ALL_LEVELS',
  'INTERMEDIATE',
  'HIGH_ENERGY',
] as const;
export type WellnessLevel = (typeof WELLNESS_LEVELS)[number];

export type UserRole = 'MEMBER' | 'COACH' | 'ADMIN';
export type CoachApprovalStatus =
  | 'DRAFT'
  | 'PENDING_REVIEW'
  | 'CHANGES_REQUESTED'
  | 'APPROVED'
  | 'REJECTED';

export type BookingEntitlement = 'DROP_IN' | 'PACK_CREDIT' | 'MEMBERSHIP' | 'FREE';

export interface MemberPassPlan {
  id: string;
  targetRole: 'MEMBER';
  kind: 'CREDIT_PACK' | 'MONTHLY_UNLIMITED';
  name: string;
  priceInr: number;
  pricePaise: number;
  creditsIncluded: number;
  validityDays: number;
  validityLabel: string;
  autoRenews: boolean;
  badge: string;
  description: string;
}

export interface CoachSubscriptionPlan {
  id: string;
  targetRole: 'COACH';
  kind: 'COACH_SUBSCRIPTION';
  name: string;
  priceInr: number;
  pricePaise: number;
  dailyClassLimit: number | null; // null = unlimited classes per day
  limitLabel: string;
  validityDays: number;
  badge: string;
  description: string;
}

export const MEMBER_PASS_PLANS: readonly MemberPassPlan[] = [
  {
    id: 'plan-member-monthly-30',
    targetRole: 'MEMBER',
    kind: 'MONTHLY_UNLIMITED',
    name: 'Unlimited Monthly Membership',
    priceInr: 2999,
    pricePaise: 299900,
    creditsIncluded: 30,
    validityDays: 30,
    validityLabel: '1 month',
    autoRenews: true,
    badge: 'Best Value • 30 Credits',
    description: '30 credits (~₹100/session) • 1 month validity • Auto-renews monthly',
  },
  {
    id: 'plan-member-pack-15',
    targetRole: 'MEMBER',
    kind: 'CREDIT_PACK',
    name: '15-Class Studio Pass',
    priceInr: 2199,
    pricePaise: 219900,
    creditsIncluded: 15,
    validityDays: 60,
    validityLabel: '60 days',
    autoRenews: false,
    badge: 'Most Popular • 15 Credits',
    description: '15 credits (~₹147/session) • 60 days validity • Early-cancel credit refund',
  },
  {
    id: 'plan-member-pack-10',
    targetRole: 'MEMBER',
    kind: 'CREDIT_PACK',
    name: '10-Class Pass',
    priceInr: 1499,
    pricePaise: 149900,
    creditsIncluded: 10,
    validityDays: 45,
    validityLabel: '45 days',
    autoRenews: false,
    badge: 'Flexible • 10 Credits',
    description: '10 credits (~₹150/session) • 45 days validity • Early-cancel credit refund',
  },
] as const;

export const COACH_SUBSCRIPTION_PLANS: readonly CoachSubscriptionPlan[] = [
  {
    id: 'plan-coach-starter',
    targetRole: 'COACH',
    kind: 'COACH_SUBSCRIPTION',
    name: 'Starter Coach',
    priceInr: 499,
    pricePaise: 49900,
    dailyClassLimit: 1,
    limitLabel: '1 class / day',
    validityDays: 30,
    badge: 'Solo Trainer',
    description: 'Host up to 1 live wellness class per day with built-in LiveKit HD video.',
  },
  {
    id: 'plan-coach-pro',
    targetRole: 'COACH',
    kind: 'COACH_SUBSCRIPTION',
    name: 'Pro Coach',
    priceInr: 999,
    pricePaise: 99900,
    dailyClassLimit: 2,
    limitLabel: '2 classes / day',
    validityDays: 30,
    badge: 'Most Popular',
    description: 'Host up to 2 live classes per day — ideal for morning & evening batches.',
  },
  {
    id: 'plan-coach-unlimited',
    targetRole: 'COACH',
    kind: 'COACH_SUBSCRIPTION',
    name: 'Studio Unlimited',
    priceInr: 1999,
    pricePaise: 199900,
    dailyClassLimit: null,
    limitLabel: 'Unlimited / day',
    validityDays: 30,
    badge: 'Best for Studios',
    description: 'Unlimited live classes per day across Yoga, Zumba, Pilates & Mindfulness.',
  },
] as const;

export const EARLY_CANCEL_HOURS = 4;
export const SPOT_HOLD_SECONDS = 600;
