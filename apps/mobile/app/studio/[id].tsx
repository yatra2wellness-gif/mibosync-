import React, { useCallback, useEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import {
  AttendanceRosterItem,
  connectToMiboLiveRoom,
  fetchRoomAttendance,
  fetchRoomMessages,
  LiveKitTokenResponse,
  overrideMemberAttendance,
  postRoomMessage,
  RoomMessageItem,
  upvoteRoomQuestion,
} from '../../src/services/livekitClient';
import { useMiboStore } from '../../src/store/useMiboStore';
import { colors, spacing } from '../../src/theme';

const ATTENDANCE_CYCLE: Array<'PRESENT' | 'LATE' | 'ABSENT'> = ['PRESENT', 'LATE', 'ABSENT'];

export default function LiveWellnessStudioScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { token, user } = useMiboStore();
  const isCoach = user?.role === 'COACH';

  const [micOn, setMicOn] = useState(isCoach);
  const [camOn, setCamOn] = useState(true);
  const [mirrorView, setMirrorView] = useState(true);
  const [musicOn, setMusicOn] = useState(true);
  const [handRaised, setHandRaised] = useState(false);

  const [roomConn, setRoomConn] = useState<LiveKitTokenResponse | null>(null);
  const [connStatus, setConnStatus] = useState<'CONNECTING' | 'CONNECTED' | 'PREVIEW'>('CONNECTING');
  const [connError, setConnError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<'CHAT' | 'ROSTER'>('CHAT');
  const [composeType, setComposeType] = useState<'CHAT' | 'QUESTION'>('CHAT');
  const [chatText, setChatText] = useState('');
  const [messages, setMessages] = useState<RoomMessageItem[]>([]);
  const [roster, setRoster] = useState<AttendanceRosterItem[]>([]);

  const refreshLiveData = useCallback(
    async (roomId: string, authToken: string) => {
      const [msgs, att] = await Promise.all([
        fetchRoomMessages(roomId, authToken).catch(() => []),
        fetchRoomAttendance(roomId, authToken).catch(() => []),
      ]);
      setMessages(msgs);
      setRoster(att);
    },
    [],
  );

  const connectRoom = useCallback(async () => {
    if (!id) return;
    if (!token) {
      setConnStatus('PREVIEW');
      setConnError('Sign in as a booked Member or Coach to mint a LiveKit JWT token.');
      return;
    }
    setConnStatus('CONNECTING');
    setConnError(null);
    try {
      const bundle = await connectToMiboLiveRoom({
        sessionOrRoomId: id,
        token,
        isCoach,
      });
      setRoomConn(bundle);
      setConnStatus('CONNECTED');
      await refreshLiveData(bundle.room.id, token);
    } catch (err) {
      setConnStatus('PREVIEW');
      setConnError(err instanceof Error ? err.message : 'Unable to connect to live room');
    }
  }, [id, token, isCoach, refreshLiveData]);

  useEffect(() => {
    void connectRoom();
  }, [connectRoom]);

  const sendMessage = async () => {
    const trimmed = chatText.trim();
    if (!trimmed) return;
    setChatText('');

    if (token && roomConn) {
      try {
        const created = await postRoomMessage(roomConn.room.id, token, composeType, trimmed);
        setMessages((prev) => [...prev, created]);
        return;
      } catch (err) {
        Alert.alert('Message Error', err instanceof Error ? err.message : 'Unable to send message');
        return;
      }
    }

    setMessages((prev) => [
      ...prev,
      {
        id: String(Date.now()),
        roomId: id || 'preview',
        senderId: user?.id || 'local',
        senderName: user?.fullName || 'You',
        senderRole: user?.role || 'MEMBER',
        type: composeType,
        body: trimmed,
        upvotes: composeType === 'QUESTION' ? 1 : 0,
        upvotedBy: [],
        isAnswered: false,
        createdAt: new Date().toISOString(),
      },
    ]);
  };

  const handleUpvote = async (questionId: string) => {
    if (!token || !roomConn) return;
    try {
      const updated = await upvoteRoomQuestion(roomConn.room.id, questionId, token);
      setMessages((prev) => prev.map((m) => (m.id === updated.id ? updated : m)));
    } catch {
      // Ignore transient upvote error
    }
  };

  const handleOverrideAttendance = async (item: AttendanceRosterItem) => {
    if (!isCoach || !token) return;
    const nextIdx = (ATTENDANCE_CYCLE.indexOf(item.status) + 1) % ATTENDANCE_CYCLE.length;
    const nextStatus = ATTENDANCE_CYCLE[nextIdx];
    try {
      const updated = await overrideMemberAttendance(item.id, nextStatus, token);
      setRoster((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
    } catch (err) {
      Alert.alert('Override Failed', err instanceof Error ? err.message : 'Could not update attendance');
    }
  };

  return (
    <View style={styles.container}>
      {/* LiveKit WebRTC Stage Header & Token Telemetry */}
      <View style={styles.stage}>
        <View style={styles.rowBetween}>
          <Text style={styles.liveTag}>
            {connStatus === 'CONNECTED' ? '● LIVE • LIVEKIT JWT READY' : '◌ STUDIO PREVIEW'}
            {mirrorView ? ' • MIRROR' : ''}
          </Text>
          <Pressable
            onPress={() => (roomConn && token ? refreshLiveData(roomConn.room.id, token) : connectRoom())}
            style={styles.refreshChip}
          >
            <Text style={styles.refreshText}>↻ Sync</Text>
          </Pressable>
        </View>

        <Text style={styles.stageTitle}>
          {roomConn ? roomConn.roomName : `Session Room: ${id}`}
        </Text>
        <Text style={styles.stageCue}>
          {connStatus === 'CONNECTED' && roomConn
            ? `${roomConn.livekitUrl} • ${roomConn.canPublish ? 'Coach Broadcaster' : 'Member Stream'} • Auto-Attendance Active`
            : connError || 'Connecting to MIBOSYNC LiveKit server...'}
        </Text>
        <Text style={styles.stageCue}>
          {musicOn ? '🎵 Studio Ambient Audio On' : '🔇 Studio Music Muted'} • {roster.length} in Roster
        </Text>
      </View>

      {/* Media Controls */}
      <View style={styles.controls}>
        <Pressable style={styles.ctrlBtn} onPress={() => setMicOn((v) => !v)}>
          <Text style={styles.ctrlText}>{micOn ? '🎙 Mic On' : '🔇 Muted'}</Text>
        </Pressable>
        <Pressable style={styles.ctrlBtn} onPress={() => setCamOn((v) => !v)}>
          <Text style={styles.ctrlText}>{camOn ? '📷 Cam On' : '🚫 Off'}</Text>
        </Pressable>
        {isCoach ? (
          <>
            <Pressable style={styles.ctrlBtn} onPress={() => setMirrorView((v) => !v)}>
              <Text style={styles.ctrlText}>🪞 Mirror</Text>
            </Pressable>
            <Pressable style={styles.ctrlBtn} onPress={() => setMusicOn((v) => !v)}>
              <Text style={styles.ctrlText}>🎵 Audio</Text>
            </Pressable>
          </>
        ) : (
          <Pressable
            style={[styles.ctrlBtn, handRaised && styles.ctrlBtnActive]}
            onPress={() => setHandRaised((v) => !v)}
          >
            <Text style={styles.ctrlText}>{handRaised ? '✋ Cancel' : '✋ Form Help'}</Text>
          </Pressable>
        )}
      </View>

      {/* Panel Tabs: Chat & Q&A vs Live Attendance Roster */}
      <View style={styles.tabRow}>
        <Pressable
          style={[styles.tabBtn, activeTab === 'CHAT' && styles.tabBtnActive]}
          onPress={() => setActiveTab('CHAT')}
        >
          <Text style={[styles.tabText, activeTab === 'CHAT' && styles.tabTextActive]}>
            Chat &amp; Q&amp;A ({messages.length})
          </Text>
        </Pressable>
        <Pressable
          style={[styles.tabBtn, activeTab === 'ROSTER' && styles.tabBtnActive]}
          onPress={() => setActiveTab('ROSTER')}
        >
          <Text style={[styles.tabText, activeTab === 'ROSTER' && styles.tabTextActive]}>
            Attendance ({roster.length})
          </Text>
        </Pressable>
      </View>

      {activeTab === 'CHAT' ? (
        <>
          <ScrollView style={styles.chatList} contentContainerStyle={{ gap: 8, padding: spacing.md }}>
            {messages.length === 0 ? (
              <Text style={styles.emptyText}>
                Welcome to MIBOSYNC Live Studio! Roll out your mat and send a message or posture question below.
              </Text>
            ) : (
              messages.map((m) => (
                <View key={m.id} style={[styles.msgBubble, m.type === 'QUESTION' && styles.questionBubble]}>
                  <View style={styles.rowBetween}>
                    <Text style={styles.msgSender}>
                      {m.senderName} {m.type === 'QUESTION' ? '• Q&A' : ''}
                    </Text>
                    {m.type === 'QUESTION' && (
                      <Pressable style={styles.upvoteBtn} onPress={() => handleUpvote(m.id)}>
                        <Text style={styles.upvoteText}>▲ {m.upvotes}</Text>
                      </Pressable>
                    )}
                  </View>
                  <Text style={styles.msgBody}>{m.body}</Text>
                </View>
              ))
            )}
          </ScrollView>

          <View style={styles.composerWrap}>
            <View style={styles.modeRow}>
              <Pressable
                style={[styles.modeChip, composeType === 'CHAT' && styles.modeChipActive]}
                onPress={() => setComposeType('CHAT')}
              >
                <Text style={[styles.modeText, composeType === 'CHAT' && styles.modeTextActive]}>Chat</Text>
              </Pressable>
              <Pressable
                style={[styles.modeChip, composeType === 'QUESTION' && styles.modeChipActive]}
                onPress={() => setComposeType('QUESTION')}
              >
                <Text style={[styles.modeText, composeType === 'QUESTION' && styles.modeTextActive]}>
                  Posture Q&amp;A
                </Text>
              </Pressable>
            </View>
            <View style={styles.inputRow}>
              <TextInput
                style={styles.input}
                value={chatText}
                onChangeText={setChatText}
                placeholder={
                  composeType === 'QUESTION'
                    ? 'Ask a posture or modification question...'
                    : 'Message live studio...'
                }
                placeholderTextColor={colors.muted}
              />
              <Pressable style={styles.sendBtn} onPress={sendMessage}>
                <Text style={styles.sendText}>Send</Text>
              </Pressable>
            </View>
          </View>
        </>
      ) : (
        <ScrollView style={styles.chatList} contentContainerStyle={{ gap: 8, padding: spacing.md }}>
          {isCoach ? (
            <Text style={styles.rosterHint}>Tap any member status pill to manually override attendance.</Text>
          ) : null}
          {roster.length === 0 ? (
            <Text style={styles.emptyText}>No attendance records synced yet for this live room.</Text>
          ) : (
            roster.map((item) => (
              <View key={item.id} style={styles.rosterCard}>
                <View>
                  <Text style={styles.rosterName}>{item.memberName}</Text>
                  <Text style={styles.stageCue}>
                    {Math.round(item.totalSeconds / 60)} mins attended
                    {item.manualOverride ? ' • Coach Override' : ' • LiveKit Auto'}
                  </Text>
                </View>
                <Pressable
                  style={[
                    styles.statusPill,
                    item.status === 'PRESENT'
                      ? styles.pillPresent
                      : item.status === 'LATE'
                        ? styles.pillLate
                        : styles.pillAbsent,
                  ]}
                  onPress={() => handleOverrideAttendance(item)}
                  disabled={!isCoach}
                >
                  <Text style={styles.pillText}>{item.status}</Text>
                </Pressable>
              </View>
            ))
          )}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  stage: {
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    padding: spacing.md,
    gap: 5,
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  liveTag: { color: colors.error, fontSize: 11, fontWeight: '800' },
  refreshChip: {
    backgroundColor: colors.surfaceAlt,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  refreshText: { color: colors.primary, fontSize: 11, fontWeight: '700' },
  stageTitle: { color: colors.text, fontSize: 17, fontWeight: '700' },
  stageCue: { color: colors.muted, fontSize: 12 },
  controls: {
    flexDirection: 'row',
    gap: 8,
    padding: spacing.sm,
    backgroundColor: colors.surfaceAlt,
  },
  ctrlBtn: {
    flex: 1,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: 10,
    borderRadius: 10,
    alignItems: 'center',
  },
  ctrlBtnActive: { borderColor: colors.warning },
  ctrlText: { color: colors.text, fontSize: 12, fontWeight: '600' },
  tabRow: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  tabBtn: {
    flex: 1,
    paddingVertical: 11,
    alignItems: 'center',
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  tabBtnActive: { borderBottomColor: colors.primary },
  tabText: { color: colors.muted, fontSize: 12, fontWeight: '700' },
  tabTextActive: { color: colors.primary },
  chatList: { flex: 1 },
  emptyText: { color: colors.muted, fontSize: 13, lineHeight: 19 },
  msgBubble: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    padding: 10,
    gap: 4,
  },
  questionBubble: { borderColor: colors.primary },
  msgSender: { color: colors.primary, fontSize: 12, fontWeight: '700' },
  msgBody: { color: colors.text, fontSize: 13 },
  upvoteBtn: {
    backgroundColor: colors.surfaceAlt,
    borderWidth: 1,
    borderColor: colors.primary,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  upvoteText: { color: colors.primary, fontSize: 11, fontWeight: '800' },
  composerWrap: {
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    padding: spacing.sm,
    gap: 8,
  },
  modeRow: { flexDirection: 'row', gap: 8 },
  modeChip: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.border,
  },
  modeChipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  modeText: { color: colors.muted, fontSize: 11, fontWeight: '700' },
  modeTextActive: { color: colors.primaryText },
  inputRow: { flexDirection: 'row', gap: 8 },
  input: {
    flex: 1,
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
    color: colors.text,
    fontSize: 13,
  },
  sendBtn: {
    backgroundColor: colors.primary,
    paddingHorizontal: 16,
    borderRadius: 12,
    justifyContent: 'center',
  },
  sendText: { color: colors.primaryText, fontSize: 13, fontWeight: '700' },
  rosterHint: { color: colors.muted, fontSize: 11 },
  rosterCard: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    padding: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  rosterName: { color: colors.text, fontSize: 14, fontWeight: '700' },
  statusPill: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999 },
  pillPresent: { backgroundColor: colors.success },
  pillLate: { backgroundColor: colors.warning },
  pillAbsent: { backgroundColor: colors.error },
  pillText: { color: '#FFFFFF', fontSize: 11, fontWeight: '800' },
});
