# MIBOSYNC — Get in Sync With Yourself

Cross-platform live wellness sessions mobile app (**Yoga, Zumba, Pilates, Meditation, Mobility**) built with **React Native (Expo Router)**, **Fastify + TypeScript**, **PostgreSQL (Prisma)**, **LiveKit**, and **Razorpay / Stripe**.

## Monorepo Layout

- `packages/shared` — Shared TypeScript types, Zod validation schemas, Member Pass & Coach Subscription tier definitions.
- `apps/api` — Fastify REST & Webhook API (`auth`, `coach` + `admin` KYC/Certification approvals, `plans`, `sessions` with daily coach quota enforcement, `bookings` with atomic spot holds & FIFO credit ledger, and `live` LiveKit room tokens, chat, Q&A & automated attendance).
- `apps/mobile` — React Native (Expo Router) mobile app with Member, Coach, Onboarding, Admin Approval, and Live Studio screens.

## Configured Pricing Tiers

### Member Passes & Membership
| Plan | Price | Credits | Validity |
| :--- | :--- | :--- | :--- |
| **Unlimited Monthly Membership** | ₹2,999 / mo | 30 credits | 1 month (auto-renews) |
| **15-Class Studio Pass** | ₹2,199 | 15 credits | 60 days |
| **10-Class Pass** | ₹1,499 | 10 credits | 45 days |

### Coach Registration Subscriptions (Unlocked After Admin KYC & Cert Approval)
| Coach Plan | Monthly Fee | Daily Class Limit |
| :--- | :--- | :--- |
| **Starter Coach** | ₹499 / mo | 1 class / day |
| **Pro Coach** | ₹999 / mo | 2 classes / day |
| **Studio Unlimited** | ₹1,999 / mo | Unlimited / day |

## Quick Start

```bash
# 1. Install dependencies
pnpm install

# 2. Run API tests & typechecks
pnpm test
pnpm typecheck

# 3. Start local PostgreSQL & LiveKit (optional for production DB mode)
docker compose up -d

# 4. Run Backend API (runs immediately with seeded dev store on :4000)
pnpm dev:api

# 5. Start Expo Mobile App
pnpm dev:mobile
```

> **Note on LiveKit & Razorpay Native Modules:** For production WebRTC video (`@livekit/react-native`) and Razorpay Checkout SDK on iOS/Android devices, build an Expo Development Client (`npx expo prebuild` / `eas build --profile development`).
