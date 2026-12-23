import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import type {
  ChatReplyRef,
  ChatRoom,
  EndedReason,
  MatchingPreferences,
  ReportCategory,
} from '../types/veylora';
import { generateSafeRoomId, pickBestMatch, type QueueCandidate } from '../utils/matching';
import { isValidReactionEmoji, sanitizeMessageText } from '../utils/moderation';

export interface MatchAttemptResult {
  matchedRoomId: string | null;
  waiting: boolean;
}

/**
 * Joins the live matchmaking queue and attempts to pair atomically with a
 * compatible waiting user from the same community.
 */
export async function enterMatchmaking(
  uid: string,
  alias: string,
  prefs: MatchingPreferences,
  blockedIds: Set<string>,
  shareInterests: boolean,
): Promise<MatchAttemptResult> {
  const interests = shareInterests ? prefs.interests.slice(0, 5) : [];
  const queueRef = doc(db, 'matchQueue', uid);

  // Step 1: Query compatible waiting peers in the selected community.
  let candidates: QueueCandidate[] = [];
  try {
    const q = query(
      collection(db, 'matchQueue'),
      where('status', '==', 'waiting'),
      where('community', '==', prefs.community),
      limit(20),
    );
    const snap = await getDocs(q);
    candidates = snap.docs.map((docSnap) => docSnap.data() as QueueCandidate);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'matchQueue');
  }

  // Step 2: Clear any leftover queue entry for this session, then register cleanly as waiting.
  try {
    await deleteDoc(queueRef).catch(() => {
      // Ignore if no previous entry exists.
    });
    await setDoc(queueRef, {
      uid,
      alias: alias.slice(0, 40),
      community: prefs.community,
      language: prefs.language.slice(0, 40),
      interests,
      status: 'waiting',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `matchQueue/${uid}`);
  }

  // Step 3: If a compatible peer exists, pair atomically via writeBatch.
  const picked = pickBestMatch(
    uid,
    prefs.community,
    prefs.language,
    interests,
    candidates,
    blockedIds,
  );

  if (!picked) {
    return { matchedRoomId: null, waiting: true };
  }

  const peer = picked.candidate;
  const roomId = generateSafeRoomId('vk');
  const roomRef = doc(db, 'rooms', roomId);
  const peerQueueRef = doc(db, 'matchQueue', peer.uid);
  const roomLanguage =
    prefs.language !== 'Any Language'
      ? prefs.language
      : peer.language !== 'Any Language'
        ? peer.language
        : 'Any Language';

  try {
    const batch = writeBatch(db);
    batch.set(roomRef, {
      participantA: peer.uid,
      participantB: uid,
      participantAAlias: peer.alias.slice(0, 40),
      participantBAlias: alias.slice(0, 40),
      community: prefs.community,
      language: roomLanguage.slice(0, 40),
      sharedInterests: picked.sharedInterests.slice(0, 5),
      status: 'active',
      typingA: false,
      typingB: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.update(peerQueueRef, {
      status: 'matched',
      roomId,
      matchedWith: uid,
      updatedAt: serverTimestamp(),
    });

    batch.update(queueRef, {
      status: 'matched',
      roomId,
      matchedWith: peer.uid,
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
    return { matchedRoomId: roomId, waiting: false };
  } catch {
    // Peer was likely claimed by someone else simultaneously; stay waiting safely.
    return { matchedRoomId: null, waiting: true };
  }
}

export async function leaveMatchmakingQueue(uid: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'matchQueue', uid));
  } catch {
    // Safe no-op if already removed.
  }
}

/**
 * Creates a shareable private invite room so two real people can connect
 * immediately even when the general queue is quiet.
 */
export async function createInviteRoom(
  uid: string,
  alias: string,
  prefs: MatchingPreferences,
  shareInterests: boolean,
): Promise<string> {
  const roomId = generateSafeRoomId('inv');
  const roomRef = doc(db, 'rooms', roomId);
  try {
    await setDoc(roomRef, {
      participantA: uid,
      participantB: 'OPEN',
      participantAAlias: alias.slice(0, 40),
      participantBAlias: 'Waiting',
      community: prefs.community,
      language: prefs.language.slice(0, 40),
      sharedInterests: shareInterests ? prefs.interests.slice(0, 5) : [],
      status: 'waiting_invite',
      typingA: false,
      typingB: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return roomId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `rooms/${roomId}`);
  }
}

/**
 * Joins an existing open invite room if valid and not created by self.
 */
export async function joinInviteRoom(
  roomId: string,
  uid: string,
  alias: string,
): Promise<{ joined: boolean; room?: ChatRoom; reason?: string }> {
  const roomRef = doc(db, 'rooms', roomId);
  let snap;
  try {
    snap = await getDoc(roomRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `rooms/${roomId}`);
  }

  if (!snap.exists()) {
    return { joined: false, reason: 'This conversation link does not exist or has expired.' };
  }

  const data = snap.data() as Omit<ChatRoom, 'id'>;
  if (data.participantA === uid || data.participantB === uid) {
    return { joined: true, room: { id: roomId, ...data } };
  }

  if (data.status !== 'waiting_invite' || data.participantB !== 'OPEN') {
    return { joined: false, reason: 'This conversation already has two participants or has ended.' };
  }

  try {
    await updateDoc(roomRef, {
      participantB: uid,
      participantBAlias: alias.slice(0, 40),
      status: 'active',
      updatedAt: serverTimestamp(),
    });
    return {
      joined: true,
      room: {
        id: roomId,
        ...data,
        participantB: uid,
        participantBAlias: alias.slice(0, 40),
        status: 'active',
      },
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `rooms/${roomId}`);
  }
}

export async function sendChatMessage(
  roomId: string,
  senderId: string,
  senderAlias: string,
  rawText: string,
  replyTo?: ChatReplyRef | null,
): Promise<void> {
  const text = sanitizeMessageText(rawText);
  if (!text) return;
  const msgId = generateSafeRoomId('m');
  const msgRef = doc(db, 'rooms', roomId, 'messages', msgId);
  const payload: Record<string, unknown> = {
    senderId,
    senderAlias: senderAlias.slice(0, 40),
    text,
    createdAt: serverTimestamp(),
  };
  if (replyTo && replyTo.messageId) {
    payload.replyTo = {
      messageId: replyTo.messageId.slice(0, 128),
      senderAlias: replyTo.senderAlias.slice(0, 40),
      text: replyTo.text.slice(0, 200),
    };
  }
  try {
    await setDoc(msgRef, payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `rooms/${roomId}/messages/${msgId}`);
  }
}

/**
 * Toggles a single-tap emoji reaction for the current participant on a message.
 * Uses a bounded map of at most 2 entries (one per room participant).
 */
export async function toggleMessageReaction(
  roomId: string,
  messageId: string,
  uid: string,
  emoji: string,
  currentReactions?: Record<string, string>,
): Promise<void> {
  if (!isValidReactionEmoji(emoji)) return;
  const next: Record<string, string> = { ...(currentReactions || {}) };
  if (next[uid] === emoji) {
    delete next[uid];
  } else {
    // Keep strictly within the 2-participant cap.
    const keys = Object.keys(next);
    if (!(uid in next) && keys.length >= 2) {
      delete next[keys[0]];
    }
    next[uid] = emoji;
  }

  const msgRef = doc(db, 'rooms', roomId, 'messages', messageId);
  try {
    await updateDoc(msgRef, { reactions: next });
  } catch (error) {
    console.warn('Reaction update skipped:', error);
  }
}

/**
 * Signals mutual interest in resuming an ended conversation within the 1-minute window.
 * If the partner has already requested a rematch, atomically creates a fresh active room.
 */
export async function requestTalkAgain(
  room: ChatRoom,
  isParticipantA: boolean,
  partnerUid: string,
  partnerAlias: string,
  selfUid: string,
  selfAlias: string,
): Promise<{ rematchRoomId: string | null }> {
  const roomRef = doc(db, 'rooms', room.id);
  const partnerAlreadyAgreed = isParticipantA ? Boolean(room.talkAgainB) : Boolean(room.talkAgainA);

  if (partnerAlreadyAgreed && !room.rematchRoomId && partnerUid !== 'OPEN') {
    const newRoomId = generateSafeRoomId('rm');
    const newRoomRef = doc(db, 'rooms', newRoomId);
    const batch = writeBatch(db);
    batch.set(newRoomRef, {
      participantA: isParticipantA ? selfUid : partnerUid,
      participantB: isParticipantA ? partnerUid : selfUid,
      participantAAlias: (isParticipantA ? selfAlias : partnerAlias).slice(0, 40),
      participantBAlias: (isParticipantA ? partnerAlias : selfAlias).slice(0, 40),
      community: room.community,
      language: room.language.slice(0, 40),
      sharedInterests: room.sharedInterests.slice(0, 5),
      status: 'active',
      typingA: false,
      typingB: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.update(roomRef, {
      [isParticipantA ? 'talkAgainA' : 'talkAgainB']: true,
      rematchRoomId: newRoomId,
      updatedAt: serverTimestamp(),
    });
    try {
      await batch.commit();
      return { rematchRoomId: newRoomId };
    } catch (error) {
      console.warn('Rematch room creation skipped:', error);
      return { rematchRoomId: null };
    }
  }

  try {
    await updateDoc(roomRef, {
      [isParticipantA ? 'talkAgainA' : 'talkAgainB']: true,
      updatedAt: serverTimestamp(),
    });
    return { rematchRoomId: room.rematchRoomId ?? null };
  } catch (error) {
    console.warn('Talk again signal skipped:', error);
    return { rematchRoomId: null };
  }
}

/**
 * Triggers a clean browser download of a plain-text chat transcript.
 */
export function downloadChatTranscript(filename: string, content: string): void {
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function setRoomTyping(
  roomId: string,
  isParticipantA: boolean,
  isTyping: boolean,
): Promise<void> {
  const roomRef = doc(db, 'rooms', roomId);
  const payload: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (isParticipantA) payload.typingA = isTyping;
  else payload.typingB = isTyping;

  try {
    await updateDoc(roomRef, payload);
  } catch {
    // Non-critical if room just ended.
  }
}

export async function markRoomRead(
  roomId: string,
  isParticipantA: boolean,
): Promise<void> {
  const roomRef = doc(db, 'rooms', roomId);
  const payload: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (isParticipantA) payload.lastReadA = serverTimestamp();
  else payload.lastReadB = serverTimestamp();

  try {
    await updateDoc(roomRef, payload);
  } catch {
    // Non-critical if room already ended.
  }
}

export async function endRoom(
  roomId: string,
  uid: string,
  reason: EndedReason = 'left',
): Promise<void> {
  const roomRef = doc(db, 'rooms', roomId);
  try {
    await updateDoc(roomRef, {
      status: 'ended',
      endedBy: uid,
      endedReason: reason,
      typingA: false,
      typingB: false,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    console.warn('End room skipped:', error);
  }
}

export async function blockParticipant(
  ownerUid: string,
  partnerUid: string,
  partnerAlias: string,
  roomId: string | null,
  reason: string = 'Blocked during conversation',
): Promise<void> {
  const blockRef = doc(db, 'users', ownerUid, 'blocked', partnerUid);
  const batch = writeBatch(db);
  batch.set(blockRef, {
    blockedUserId: partnerUid,
    alias: partnerAlias.slice(0, 40),
    reason: reason.slice(0, 200),
    createdAt: serverTimestamp(),
  });

  if (roomId) {
    const roomRef = doc(db, 'rooms', roomId);
    batch.update(roomRef, {
      status: 'ended',
      endedBy: ownerUid,
      endedReason: 'blocked',
      typingA: false,
      typingB: false,
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${ownerUid}/blocked/${partnerUid}`);
  }
}

export async function unblockUser(ownerUid: string, blockedUserId: string): Promise<void> {
  const blockRef = doc(db, 'users', ownerUid, 'blocked', blockedUserId);
  try {
    await deleteDoc(blockRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${ownerUid}/blocked/${blockedUserId}`);
  }
}

export async function submitSafetyReport(
  reporterId: string,
  reportedUserId: string,
  roomId: string,
  category: ReportCategory,
  details: string,
  shouldEndRoom: boolean,
): Promise<void> {
  const reportId = generateSafeRoomId('rep');
  const reportRef = doc(db, 'reports', reportId);

  try {
    await setDoc(reportRef, {
      reporterId,
      reportedUserId,
      roomId,
      category,
      details: details.trim().slice(0, 500),
      status: 'open',
      createdAt: serverTimestamp(),
    });

    if (shouldEndRoom) {
      await endRoom(roomId, reporterId, 'reported');
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `reports/${reportId}`);
  }
}
