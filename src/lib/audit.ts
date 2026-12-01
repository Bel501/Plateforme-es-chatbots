import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { db } from './firebase';

export async function recordAuditLog(params: {
  workspaceId: string;
  ownerId: string;
  actorEmail: string;
  action: string;
  target: string;
  details: string;
}): Promise<void> {
  if (!params.workspaceId || !params.ownerId) return;
  const logId = `log_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  try {
    await setDoc(doc(db, 'workspaces', params.workspaceId, 'auditLogs', logId), {
      ownerId: params.ownerId,
      actorEmail: (params.actorEmail || 'system@synapseflow.io').slice(0, 254),
      action: params.action.slice(0, 100),
      target: params.target.slice(0, 160),
      details: params.details.slice(0, 500),
      createdAt: serverTimestamp(),
    });
  } catch {
    // Audit logging is best-effort for non-blocking UX; primary Firestore write rules handle strict enforcement.
  }
}
