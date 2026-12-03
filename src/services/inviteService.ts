import { User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  onSnapshot,
  query,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import { Invite, UserProfile, UserRole } from '../types/models';
import { logAuditEvent } from './auditService';

export function generateInviteToken(): string {
  const chars = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => chars[b % chars.length]).join('');
}

export async function createInvite(input: {
  householdId: string;
  householdName: string;
  targetRole: UserRole;
  invitedLabel: string;
  targetEmail?: string | null;
  invitedByUid: string;
  actorName: string;
  expiresInDays?: number;
}): Promise<Invite> {
  const token = generateInviteToken();
  const now = Date.now();
  const expiresAtMs = now + (input.expiresInDays ?? 7) * 86_400_000;

  await setDoc(doc(db, 'invites', token), {
    token,
    householdId: input.householdId,
    householdName: input.householdName,
    targetRole: input.targetRole,
    invitedLabel: input.invitedLabel.trim() || (input.targetRole === 'kid' ? 'Kid' : 'Home Manager'),
    targetEmail: input.targetEmail?.trim().toLowerCase() || null,
    status: 'pending',
    invitedByUid: input.invitedByUid,
    acceptedByUid: null,
    expiresAt: Timestamp.fromMillis(expiresAtMs),
    createdAt: now,
  });

  await logAuditEvent(input.householdId, {
    action: 'invite_created',
    actorUid: input.invitedByUid,
    actorName: input.actorName,
    targetType: 'invite',
    targetId: token,
    metadata: { targetRole: input.targetRole, invitedLabel: input.invitedLabel },
  });

  return {
    token,
    householdId: input.householdId,
    householdName: input.householdName,
    targetRole: input.targetRole,
    invitedLabel: input.invitedLabel,
    targetEmail: input.targetEmail?.trim().toLowerCase() || null,
    status: 'pending',
    invitedByUid: input.invitedByUid,
    acceptedByUid: null,
    expiresAt: expiresAtMs,
    createdAt: now,
  };
}

function normalizeInvite(raw: Record<string, unknown>): Invite {
  const exp = raw.expiresAt as Timestamp | number;
  return {
    ...(raw as Omit<Invite, 'expiresAt'>),
    expiresAt: typeof exp === 'number' ? exp : exp.toMillis(),
  };
}

export async function getInvite(token: string): Promise<Invite | null> {
  const snap = await getDoc(doc(db, 'invites', token));
  if (!snap.exists()) return null;
  return normalizeInvite(snap.data());
}

export function subscribeHouseholdInvites(
  householdId: string,
  onData: (invites: Invite[]) => void
): () => void {
  const q = query(collection(db, 'invites'), where('householdId', '==', householdId));
  return onSnapshot(q, (snap) => {
    const list = snap.docs.map((d) => normalizeInvite(d.data()));
    list.sort((a, b) => b.createdAt - a.createdAt);
    onData(list);
  });
}

export async function revokeInvite(
  invite: Invite,
  actor: { uid: string; displayName: string }
): Promise<void> {
  await updateDoc(doc(db, 'invites', invite.token), {
    status: 'revoked',
  });
  await logAuditEvent(invite.householdId, {
    action: 'invite_revoked',
    actorUid: actor.uid,
    actorName: actor.displayName,
    targetType: 'invite',
    targetId: invite.token,
  });
}

export async function acceptInviteBatch(input: {
  invite: Invite;
  authUser: User;
  displayName: string;
  avatarId: string;
  preferredLang: string;
  isSystemAdmin: boolean;
  hasExistingUserDoc: boolean;
}): Promise<void> {
  const { invite, authUser, displayName, avatarId, preferredLang, isSystemAdmin, hasExistingUserDoc } =
    input;
  const batch = writeBatch(db);
  const now = Date.now();
  const userRef = doc(db, 'users', authUser.uid);
  const inviteRef = doc(db, 'invites', invite.token);

  if (hasExistingUserDoc) {
    batch.update(userRef, {
      displayName: displayName.trim(),
      avatarId,
      preferredLang,
      householdId: invite.householdId,
      role: invite.targetRole,
      inviteToken: invite.token,
      updatedAt: now,
      deletedAt: null,
    });
  } else {
    const profile: UserProfile = {
      uid: authUser.uid,
      email: (authUser.email ?? '').toLowerCase(),
      displayName: displayName.trim(),
      avatarId,
      preferredLang,
      isSystemAdmin,
      householdId: invite.householdId,
      role: invite.targetRole,
      inviteToken: invite.token,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    };
    batch.set(userRef, profile);
  }

  batch.update(inviteRef, {
    status: 'accepted',
    acceptedByUid: authUser.uid,
  });

  await batch.commit();

  await logAuditEvent(invite.householdId, {
    action: 'member_joined',
    actorUid: authUser.uid,
    actorName: displayName.trim(),
    targetType: 'user',
    targetId: authUser.uid,
    metadata: { role: invite.targetRole },
  });
}

export function buildInviteUrl(token: string): string {
  return `${window.location.origin}/invite/${token}`;
}

export function buildWhatsAppShareUrl(inviteUrl: string, message: string): string {
  return `https://wa.me/?text=${encodeURIComponent(`${message} ${inviteUrl}`)}`;
}
