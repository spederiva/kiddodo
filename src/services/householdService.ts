import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import { resolveMaxConsecutiveTaskDays } from '../domain/consecutiveLimit';
import { resolveDifficultyCooldownLimits } from '../domain/difficultyCooldown';
import {
  AuditLog,
  DifficultyCooldownLimits,
  Household,
  UserProfile,
  UserRole,
} from '../types/models';
import { logAuditEvent } from './auditService';

export async function createHousehold(input: {
  name: string;
  defaultLang: string;
  workweekDays: number[];
  timezone: string;
  difficultyCooldownLimits?: Partial<DifficultyCooldownLimits>;
  createdByUid: string;
  actorName: string;
}): Promise<Household> {
  const ref = doc(collection(db, 'households'));
  const now = Date.now();
  const household: Household = {
    id: ref.id,
    name: input.name.trim(),
    defaultLang: input.defaultLang,
    workweekDays: input.workweekDays,
    timezone: input.timezone,
    difficultyCooldownLimits: resolveDifficultyCooldownLimits(input.difficultyCooldownLimits),
    createdByUid: input.createdByUid,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
  };
  await setDoc(ref, household);
  await logAuditEvent(household.id, {
    action: 'household_created',
    actorUid: input.createdByUid,
    actorName: input.actorName,
    targetType: 'household',
    targetId: household.id,
    metadata: { name: household.name },
  });
  return household;
}

export function subscribeAllHouseholds(onData: (households: Household[]) => void): () => void {
  return onSnapshot(collection(db, 'households'), (snap) => {
    const list = snap.docs.map((d) => ({ ...(d.data() as Household), id: d.id }));
    list.sort((a, b) => b.createdAt - a.createdAt);
    onData(list);
  });
}

export function subscribeHousehold(
  householdId: string,
  onData: (household: Household | null) => void
): () => void {
  return onSnapshot(doc(db, 'households', householdId), (snap) => {
    onData(snap.exists() ? ({ ...(snap.data() as Household), id: snap.id }) : null);
  });
}

export async function updateHouseholdSettings(
  householdId: string,
  patch: Partial<
    Pick<
      Household,
      | 'name'
      | 'defaultLang'
      | 'workweekDays'
      | 'timezone'
      | 'difficultyCooldownLimits'
      | 'maxConsecutiveTaskDays'
    >
  >,
  actor: { uid: string; displayName: string }
): Promise<void> {
  const normalizedPatch = { ...patch };
  if ('difficultyCooldownLimits' in patch) {
    normalizedPatch.difficultyCooldownLimits = resolveDifficultyCooldownLimits(
      patch.difficultyCooldownLimits
    );
  }
  if ('maxConsecutiveTaskDays' in patch) {
    normalizedPatch.maxConsecutiveTaskDays = resolveMaxConsecutiveTaskDays(
      patch.maxConsecutiveTaskDays
    );
  }
  await updateDoc(doc(db, 'households', householdId), {
    ...normalizedPatch,
    updatedAt: Date.now(),
  });
  await logAuditEvent(householdId, {
    action: 'household_updated',
    actorUid: actor.uid,
    actorName: actor.displayName,
    targetType: 'household',
    targetId: householdId,
  });
}

export function subscribeHouseholdMembers(
  householdId: string,
  onData: (members: UserProfile[]) => void
): () => void {
  const q = query(collection(db, 'users'), where('householdId', '==', householdId));
  return onSnapshot(q, (snap) => {
    const members = snap.docs.map((d) => d.data() as UserProfile);
    members.sort((a, b) => a.displayName.localeCompare(b.displayName));
    onData(members);
  });
}

export async function updateMemberProfile(
  householdId: string,
  memberUid: string,
  patch: { displayName?: string; avatarId?: string; role?: UserRole },
  actor: { uid: string; displayName: string }
): Promise<void> {
  await updateDoc(doc(db, 'users', memberUid), {
    ...patch,
    updatedAt: Date.now(),
  });
  await logAuditEvent(householdId, {
    action: 'member_updated',
    actorUid: actor.uid,
    actorName: actor.displayName,
    targetType: 'user',
    targetId: memberUid,
    metadata: patch,
  });
}

export async function softDeleteMember(
  householdId: string,
  memberUid: string,
  memberName: string,
  actor: { uid: string; displayName: string }
): Promise<void> {
  await updateDoc(doc(db, 'users', memberUid), {
    deletedAt: Date.now(),
    updatedAt: Date.now(),
  });
  await logAuditEvent(householdId, {
    action: 'member_deleted',
    actorUid: actor.uid,
    actorName: actor.displayName,
    targetType: 'user',
    targetId: memberUid,
    metadata: { memberName },
  });
}

export async function restoreMember(
  householdId: string,
  memberUid: string,
  actor: { uid: string; displayName: string }
): Promise<void> {
  await updateDoc(doc(db, 'users', memberUid), {
    deletedAt: null,
    updatedAt: Date.now(),
  });
  await logAuditEvent(householdId, {
    action: 'member_restored',
    actorUid: actor.uid,
    actorName: actor.displayName,
    targetType: 'user',
    targetId: memberUid,
  });
}

export async function purgeMember(
  householdId: string,
  memberUid: string,
  actor: { uid: string; displayName: string }
): Promise<void> {
  await deleteDoc(doc(db, 'users', memberUid));
  await logAuditEvent(householdId, {
    action: 'member_purged',
    actorUid: actor.uid,
    actorName: actor.displayName,
    targetType: 'user',
    targetId: memberUid,
  });
}

export function subscribeAuditLogs(
  householdId: string,
  onData: (logs: AuditLog[]) => void,
  maxItems = 80
): () => void {
  const q = query(
    collection(db, 'households', householdId, 'auditLogs'),
    orderBy('createdAt', 'desc'),
    limit(maxItems)
  );
  return onSnapshot(q, (snap) => {
    onData(snap.docs.map((d) => ({ ...(d.data() as Omit<AuditLog, 'id'>), id: d.id })));
  });
}
