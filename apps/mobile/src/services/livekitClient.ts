import { apiRequest } from '../api/client';

export interface LiveRoomInfo {
  id: string;
  sessionId: string;
  livekitRoomName: string;
  startedAt: string;
  status: string;
}

export interface LiveKitTokenResponse {
  room: LiveRoomInfo;
  token: string;
  livekitUrl: string;
  roomName: string;
  canPublish: boolean;
}

export interface RoomMessageItem {
  id: string;
  roomId: string;
  senderId: string;
  senderName: string;
  senderRole: 'MEMBER' | 'COACH' | 'ADMIN';
  type: 'CHAT' | 'QUESTION';
  body: string;
  upvotes: number;
  upvotedBy: string[];
  isAnswered: boolean;
  createdAt: string;
}

export interface AttendanceRosterItem {
  id: string;
  roomId: string;
  memberId: string;
  memberName: string;
  firstJoinedAt?: string;
  lastLeftAt?: string;
  totalSeconds: number;
  status: 'PRESENT' | 'LATE' | 'ABSENT';
  handRaised: boolean;
  manualOverride: boolean;
}

/**
 * Starts the room (for Coaches) if not already live, then fetches a signed LiveKit JWT token
 * from `POST /rooms/:id/token`.
 */
export async function connectToMiboLiveRoom(params: {
  sessionOrRoomId: string;
  token: string;
  isCoach: boolean;
}): Promise<LiveKitTokenResponse> {
  const { sessionOrRoomId, token, isCoach } = params;

  let targetId = sessionOrRoomId;
  if (isCoach) {
    try {
      const started = await apiRequest<{ room: LiveRoomInfo }>(`/sessions/${sessionOrRoomId}/start-room`, {
        method: 'POST',
        token,
      });
      targetId = started.room.id;
    } catch {
      // Room may already exist or caller passed a roomId directly
    }
  }

  return apiRequest<LiveKitTokenResponse>(`/rooms/${targetId}/token`, {
    method: 'POST',
    token,
  });
}

export async function fetchRoomMessages(roomId: string, token: string): Promise<RoomMessageItem[]> {
  const res = await apiRequest<{ messages: RoomMessageItem[] }>(`/rooms/${roomId}/messages`, { token });
  return res.messages;
}

export async function postRoomMessage(
  roomId: string,
  token: string,
  type: 'CHAT' | 'QUESTION',
  body: string,
): Promise<RoomMessageItem> {
  const res = await apiRequest<{ message: RoomMessageItem }>(`/rooms/${roomId}/messages`, {
    method: 'POST',
    token,
    body: { type, body },
  });
  return res.message;
}

export async function upvoteRoomQuestion(
  roomId: string,
  questionId: string,
  token: string,
): Promise<RoomMessageItem> {
  const res = await apiRequest<{ question: RoomMessageItem }>(
    `/rooms/${roomId}/questions/${questionId}/upvote`,
    {
      method: 'POST',
      token,
    },
  );
  return res.question;
}

export async function fetchRoomAttendance(roomId: string, token: string): Promise<AttendanceRosterItem[]> {
  const res = await apiRequest<{ roomId: string; roster: AttendanceRosterItem[] }>(
    `/rooms/${roomId}/attendance`,
    { token },
  );
  return res.roster;
}

export async function overrideMemberAttendance(
  attendanceId: string,
  status: 'PRESENT' | 'LATE' | 'ABSENT',
  token: string,
): Promise<AttendanceRosterItem> {
  const res = await apiRequest<{ attendance: AttendanceRosterItem }>(`/attendance/${attendanceId}`, {
    method: 'PATCH',
    token,
    body: { status },
  });
  return res.attendance;
}
