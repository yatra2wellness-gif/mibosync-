import { FastifyInstance } from 'fastify';
import { attendanceOverrideSchema, roomMessageSchema } from '@mibosync/shared';
import { computeAttendanceStatus, mintLiveKitToken } from '../services/livekit';
import { MiboStore } from '../store/types';

export async function liveRoutes(app: FastifyInstance, opts: { db: MiboStore }) {
  const { db } = opts;

  app.post('/sessions/:id/start-room', { preHandler: [app.authenticate] }, async (request, reply) => {
    if (request.user.role !== 'COACH') {
      return reply.status(403).send({ error: 'COACH_ROLE_REQUIRED' });
    }
    const { id } = request.params as { id: string };
    const session = await db.findSessionById(id);
    if (!session || session.instructorId !== request.user.sub) {
      return reply.status(404).send({ error: 'SESSION_NOT_FOUND' });
    }

    const room = await db.getOrCreateLiveRoom(session.id);
    await db.setSessionStatus(session.id, 'LIVE');

    return reply.status(201).send({ room });
  });

  app.post('/rooms/:id/token', { preHandler: [app.authenticate] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const room = await db.findLiveRoom(id);
    if (!room) return reply.status(404).send({ error: 'ROOM_NOT_FOUND' });

    const session = await db.findSessionById(room.sessionId);
    if (!session) return reply.status(404).send({ error: 'SESSION_NOT_FOUND' });

    const user = await db.findUserById(request.user.sub);
    if (!user) return reply.status(404).send({ error: 'USER_NOT_FOUND' });

    const isCoach = session.instructorId === user.id;
    if (!isCoach) {
      const confirmed = await db.findConfirmedRegistration(session.id, user.id);
      if (!confirmed) {
        return reply.status(403).send({ error: 'CONFIRMED_REGISTRATION_REQUIRED' });
      }
    }

    const tokenBundle = await mintLiveKitToken({
      roomName: room.livekitRoomName,
      identity: user.id,
      name: user.fullName,
      isCoach,
    });

    return reply.send({ room, ...tokenBundle });
  });

  app.post('/webhooks/livekit', async (request, reply) => {
    const body = request.body as {
      event?: 'participant_joined' | 'participant_left';
      roomName?: string;
      participantIdentity?: string;
      durationSeconds?: number;
      joinedOffsetSeconds?: number;
    };

    if (!body.roomName || !body.participantIdentity) {
      return reply.send({ received: true });
    }

    const room = await db.findLiveRoomByName(body.roomName);
    if (!room) return reply.send({ received: true });

    const session = await db.findSessionById(room.sessionId);
    const member = await db.findUserById(body.participantIdentity);
    if (!session || !member || member.id === session.instructorId) {
      return reply.send({ received: true });
    }

    const duration = body.durationSeconds ?? 1800;
    const status =
      body.event === 'participant_joined'
        ? (body.joinedOffsetSeconds ?? 0) <= 600
          ? 'PRESENT'
          : 'LATE'
        : computeAttendanceStatus(body.joinedOffsetSeconds ?? 0, duration, session.durationMins);

    const attendance = await db.upsertAttendance({
      roomId: room.id,
      memberId: member.id,
      memberName: member.fullName,
      firstJoinedAt: body.event === 'participant_joined' ? new Date().toISOString() : undefined,
      lastLeftAt: body.event === 'participant_left' ? new Date().toISOString() : undefined,
      addSeconds: body.event === 'participant_left' ? duration : 0,
      status,
    });

    return reply.send({ received: true, attendance });
  });

  app.get('/rooms/:id/attendance', { preHandler: [app.authenticate] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const room = await db.findLiveRoom(id);
    if (!room) return reply.status(404).send({ error: 'ROOM_NOT_FOUND' });

    const roster = await db.listAttendance(room.id);
    return reply.send({ roomId: room.id, roster });
  });

  app.patch('/attendance/:id', { preHandler: [app.authenticate] }, async (request, reply) => {
    if (request.user.role !== 'COACH') {
      return reply.status(403).send({ error: 'COACH_ROLE_REQUIRED' });
    }
    const { id } = request.params as { id: string };
    const parsed = attendanceOverrideSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: 'VALIDATION_ERROR', details: parsed.error.flatten() });
    }

    const attendance = await db.overrideAttendance(id, parsed.data.status);
    if (!attendance) return reply.status(404).send({ error: 'ATTENDANCE_NOT_FOUND' });
    return reply.send({ attendance });
  });

  app.get('/rooms/:id/messages', { preHandler: [app.authenticate] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const room = await db.findLiveRoom(id);
    if (!room) return reply.status(404).send({ error: 'ROOM_NOT_FOUND' });

    const messages = await db.listRoomMessages(room.id);
    return reply.send({ messages });
  });

  app.post('/rooms/:id/messages', { preHandler: [app.authenticate] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const room = await db.findLiveRoom(id);
    if (!room) return reply.status(404).send({ error: 'ROOM_NOT_FOUND' });

    const parsed = roomMessageSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: 'VALIDATION_ERROR', details: parsed.error.flatten() });
    }

    const user = await db.findUserById(request.user.sub);
    if (!user) return reply.status(404).send({ error: 'USER_NOT_FOUND' });

    const message = await db.createRoomMessage({
      roomId: room.id,
      senderId: user.id,
      senderName: user.fullName,
      senderRole: user.role,
      type: parsed.data.type,
      body: parsed.data.body,
      upvotes: parsed.data.type === 'QUESTION' ? 1 : 0,
      upvotedBy: parsed.data.type === 'QUESTION' ? [user.id] : [],
      isAnswered: false,
    });
    return reply.status(201).send({ message });
  });

  app.post('/rooms/:id/questions/:qid/upvote', { preHandler: [app.authenticate] }, async (request, reply) => {
    const { qid } = request.params as { id: string; qid: string };
    const question = await db.toggleQuestionUpvote(qid, request.user.sub);
    if (!question) return reply.status(404).send({ error: 'QUESTION_NOT_FOUND' });
    return reply.send({ question });
  });
}
