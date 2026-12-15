import Fastify, { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import cors from '@fastify/cors';
import jwt from '@fastify/jwt';
import { APP_NAME, APP_TAGLINE, UserRole } from '@mibosync/shared';
import { createStore, MiboStore } from './store';
import { authRoutes } from './routes/auth';
import { coachRoutes } from './routes/coach';
import { planRoutes } from './routes/plans';
import { sessionRoutes } from './routes/sessions';
import { bookingRoutes } from './routes/bookings';
import { liveRoutes } from './routes/live';
import { uploadRoutes } from './routes/uploads';

declare module 'fastify' {
  interface FastifyInstance {
    authenticate: (request: FastifyRequest, reply: FastifyReply) => Promise<void>;
  }
}

declare module '@fastify/jwt' {
  interface FastifyJWT {
    payload: { sub: string; role: UserRole; email: string };
    user: { sub: string; role: UserRole; email: string };
  }
}

export async function buildApp(customStore?: MiboStore): Promise<{ app: FastifyInstance; db: MiboStore }> {
  const app = Fastify({ logger: false, bodyLimit: 15 * 1024 * 1024 });
  const db = customStore ?? createStore();

  await app.register(cors, { origin: true });
  await app.register(jwt, {
    secret: process.env.JWT_SECRET || 'mibosync_dev_jwt_secret',
  });

  app.decorate('authenticate', async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      await request.jwtVerify();
    } catch {
      return reply.status(401).send({ error: 'UNAUTHORIZED' });
    }
  });

  app.get('/health', async () => ({
    status: 'ok',
    app: APP_NAME,
    tagline: APP_TAGLINE,
    storage: process.env.USE_PRISMA === 'true' ? 'postgresql-prisma' : 'memory-dev',
    timestamp: new Date().toISOString(),
  }));

  await app.register(authRoutes, { db });
  await app.register(coachRoutes, { db });
  await app.register(planRoutes, { db });
  await app.register(sessionRoutes, { db });
  await app.register(bookingRoutes, { db });
  await app.register(liveRoutes, { db });
  await app.register(uploadRoutes);

  return { app, db };
}
