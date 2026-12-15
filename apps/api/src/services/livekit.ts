import { AccessToken } from 'livekit-server-sdk';

export interface MintLiveKitTokenParams {
  roomName: string;
  identity: string;
  name: string;
  isCoach: boolean;
}

export async function mintLiveKitToken(params: MintLiveKitTokenParams): Promise<{
  token: string;
  url: string;
  roomName: string;
}> {
  const apiKey = process.env.LIVEKIT_API_KEY || 'devkey';
  const apiSecret = process.env.LIVEKIT_API_SECRET || 'secret_mibosync_livekit_dev_key_32chars';
  const url = process.env.LIVEKIT_URL || 'ws://localhost:7880';

  const at = new AccessToken(apiKey, apiSecret, {
    identity: params.identity,
    name: params.name,
    ttl: '2h',
  });

  at.addGrant({
    room: params.roomName,
    roomJoin: true,
    canPublish: true,
    canSubscribe: true,
    canPublishData: true,
    roomAdmin: params.isCoach,
  });

  const token = await at.toJwt();
  return { token, url, roomName: params.roomName };
}

export function computeAttendanceStatus(joinedOffsetSeconds: number, totalSeconds: number, durationMins: number): 'PRESENT' | 'LATE' | 'ABSENT' {
  if (totalSeconds <= 0) return 'ABSENT';
  const requiredSeconds = Math.max(60, Math.floor(durationMins * 60 * 0.5));
  if (joinedOffsetSeconds <= 600 && totalSeconds >= requiredSeconds) return 'PRESENT';
  return 'LATE';
}
