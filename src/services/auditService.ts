import { addDoc, collection } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { AuditAction, AuditLog } from '../types/models';

export async function logAuditEvent(
  householdId: string,
  entry: {
    action: AuditAction;
    actorUid: string;
    actorName: string;
    targetType: AuditLog['targetType'];
    targetId: string;
    metadata?: Record<string, string | number | boolean | null>;
  }
): Promise<void> {
  await addDoc(collection(db, 'households', householdId, 'auditLogs'), {
    action: entry.action,
    actorUid: entry.actorUid,
    actorName: entry.actorName,
    targetType: entry.targetType,
    targetId: entry.targetId,
    metadata: entry.metadata ?? null,
    createdAt: Date.now(),
  });
}
