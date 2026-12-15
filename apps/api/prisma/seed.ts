import { PrismaClient } from '@prisma/client';
import { COACH_SUBSCRIPTION_PLANS, MEMBER_PASS_PLANS } from '@mibosync/shared';
import { hashPassword } from '../src/services/password';

const prisma = new PrismaClient();

async function main() {
  // Seed Member Pass Plans (30-cr Monthly ₹2,999, 15-Class ₹2,199/60d, 10-Class ₹1,499/45d)
  for (const plan of MEMBER_PASS_PLANS) {
    await prisma.passPlan.upsert({
      where: { id: plan.id },
      update: {
        name: plan.name,
        creditsIncluded: plan.creditsIncluded,
        validityDays: plan.validityDays,
        priceMinorUnits: plan.pricePaise,
        active: true,
      },
      create: {
        id: plan.id,
        targetRole: 'MEMBER',
        name: plan.name,
        kind: plan.kind,
        creditsIncluded: plan.creditsIncluded,
        dailyClassLimit: null,
        validityDays: plan.validityDays,
        priceMinorUnits: plan.pricePaise,
        active: true,
      },
    });
  }

  // Seed Coach Subscription Plans (₹499 1/day, ₹999 2/day, ₹1,999 Unlimited)
  for (const plan of COACH_SUBSCRIPTION_PLANS) {
    await prisma.passPlan.upsert({
      where: { id: plan.id },
      update: {
        name: plan.name,
        dailyClassLimit: plan.dailyClassLimit,
        validityDays: plan.validityDays,
        priceMinorUnits: plan.pricePaise,
        active: true,
      },
      create: {
        id: plan.id,
        targetRole: 'COACH',
        name: plan.name,
        kind: 'COACH_SUBSCRIPTION',
        creditsIncluded: null,
        dailyClassLimit: plan.dailyClassLimit,
        validityDays: plan.validityDays,
        priceMinorUnits: plan.pricePaise,
        active: true,
      },
    });
  }

  // Seed default Admin account
  const adminEmail = process.env.ADMIN_SEED_EMAIL || 'admin@mibosync.app';
  const adminPassword = process.env.ADMIN_SEED_PASSWORD || 'password123';
  await prisma.user.upsert({
    where: { email: adminEmail },
    update: {},
    create: {
      email: adminEmail,
      phone: '+919900000001',
      fullName: 'MIBOSYNC Admin',
      passwordHash: hashPassword(adminPassword),
      role: 'ADMIN',
    },
  });

  console.log('MIBOSYNC PostgreSQL seed completed (6 PassPlans + Admin user).');
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
