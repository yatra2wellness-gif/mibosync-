import { MemoryDb } from './memoryDb';
import { PrismaStore } from './prismaStore';
import { MiboStore } from './types';

export * from './types';
export { MemoryDb } from './memoryDb';
export { PrismaStore } from './prismaStore';

export function createStore(): MiboStore {
  const usePrisma =
    process.env.USE_PRISMA === 'true' ||
    (process.env.NODE_ENV === 'production' && Boolean(process.env.DATABASE_URL));

  if (usePrisma) {
    return new PrismaStore();
  }
  return new MemoryDb();
}
