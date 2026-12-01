/**
 * Security Rules Specification Verification Matrix
 * Covers the 12 Dirty Dozen adversarial payloads against firestore.rules.
 */
export const DIRTY_DOZEN_CASES = [
  { id: 1, target: '/leads/lead1', attack: 'shadow_field_injection', expected: 'PERMISSION_DENIED' },
  { id: 2, target: '/leads/' + 'x'.repeat(200), attack: 'oversized_doc_id', expected: 'PERMISSION_DENIED' },
  { id: 3, target: '/workspaces/ws1', attack: 'spoofed_owner_uid', expected: 'PERMISSION_DENIED' },
  { id: 4, target: '/workspaces/ws1/members/u2', attack: 'self_role_escalation', expected: 'PERMISSION_DENIED' },
  { id: 5, target: '/users/u1', attack: 'unauthenticated_pii_read', expected: 'PERMISSION_DENIED' },
  { id: 6, target: '/workspaces/wsB/agents/a1', attack: 'cross_tenant_read', expected: 'PERMISSION_DENIED' },
  { id: 7, target: '/workspaces/ws1', attack: 'unverified_email_write', expected: 'PERMISSION_DENIED' },
  { id: 8, target: '/leads/lead2', attack: 'client_spoofed_timestamp', expected: 'PERMISSION_DENIED' },
  { id: 9, target: '/workspaces/ws1', attack: 'immutable_owner_mutation', expected: 'PERMISSION_DENIED' },
  { id: 10, target: '/leads', attack: 'non_admin_pii_list', expected: 'PERMISSION_DENIED' },
  { id: 11, target: '/workspaces/ws1/agents/a1', attack: 'unbounded_array_exhaustion', expected: 'PERMISSION_DENIED' },
  { id: 12, target: '/workspaces/ws1/conversations/c1', attack: 'non_member_mutation', expected: 'PERMISSION_DENIED' },
] as const;
