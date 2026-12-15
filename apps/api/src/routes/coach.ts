import { FastifyInstance } from 'fastify';
import { adminReviewDecisionSchema, CoachApprovalStatus, coachApplicationSchema } from '@mibosync/shared';
import { MiboStore } from '../store/types';

export async function coachRoutes(app: FastifyInstance, opts: { db: MiboStore }) {
  const { db } = opts;

  app.post('/coach/application', { preHandler: [app.authenticate] }, async (request, reply) => {
    if (request.user.role !== 'COACH') {
      return reply.status(403).send({ error: 'COACH_ROLE_REQUIRED' });
    }

    const parsed = coachApplicationSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: 'VALIDATION_ERROR', details: parsed.error.flatten() });
    }

    const coach = await db.findUserById(request.user.sub);
    if (!coach) return reply.status(404).send({ error: 'USER_NOT_FOUND' });

    const application = await db.upsertCoachApplication({
      coachId: coach.id,
      ...parsed.data,
    });
    return reply.status(201).send({ application });
  });

  app.get('/coach/application/status', { preHandler: [app.authenticate] }, async (request, reply) => {
    if (request.user.role !== 'COACH') {
      return reply.status(403).send({ error: 'COACH_ROLE_REQUIRED' });
    }
    const application = await db.findCoachApplicationByCoachId(request.user.sub);
    return reply.send({ application });
  });

  app.get('/admin/coach-applications', { preHandler: [app.authenticate] }, async (request, reply) => {
    if (request.user.role !== 'ADMIN') {
      return reply.status(403).send({ error: 'ADMIN_ROLE_REQUIRED' });
    }
    const query = request.query as { status?: CoachApprovalStatus };
    const applications = await db.listCoachApplications(query.status);
    return reply.send({ applications });
  });

  app.post('/admin/coach-applications/:id/approve', { preHandler: [app.authenticate] }, async (request, reply) => {
    if (request.user.role !== 'ADMIN') {
      return reply.status(403).send({ error: 'ADMIN_ROLE_REQUIRED' });
    }
    const { id } = request.params as { id: string };
    const parsed = adminReviewDecisionSchema.safeParse(request.body ?? {});
    const note = parsed.success && parsed.data.note ? parsed.data.note : 'KYC & Certifications verified.';
    const application = await db.reviewCoachApplication(id, request.user.sub, 'APPROVED', note);
    if (!application) return reply.status(404).send({ error: 'APPLICATION_NOT_FOUND' });
    return reply.send({ application });
  });

  app.post('/admin/coach-applications/:id/request-changes', { preHandler: [app.authenticate] }, async (request, reply) => {
    if (request.user.role !== 'ADMIN') {
      return reply.status(403).send({ error: 'ADMIN_ROLE_REQUIRED' });
    }
    const { id } = request.params as { id: string };
    const parsed = adminReviewDecisionSchema.safeParse(request.body ?? {});
    const note =
      parsed.success && parsed.data.note
        ? parsed.data.note
        : 'Please re-upload clearer Certification and KYC scans.';
    const application = await db.reviewCoachApplication(id, request.user.sub, 'CHANGES_REQUESTED', note);
    if (!application) return reply.status(404).send({ error: 'APPLICATION_NOT_FOUND' });
    return reply.send({ application });
  });
}
