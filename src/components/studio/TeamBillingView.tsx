import { useState, type FormEvent } from 'react';
import { Activity, CreditCard, Shield, Trash2, UserPlus, Users, Webhook } from 'lucide-react';
import { deleteDoc, doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import { recordAuditLog } from '../../lib/audit';
import type {
  AuditLogEntry,
  BillingCycle,
  PlanTier,
  Workspace,
  WorkspaceMember,
  WorkspaceRole,
} from '../../types/saas';

interface TeamBillingViewProps {
  workspace: Workspace;
  members: WorkspaceMember[];
  auditLogs: AuditLogEntry[];
  role: WorkspaceRole;
  userEmail: string;
}

const PLAN_DETAILS: Record<
  PlanTier,
  { name: string; monthlyTnd: number; annualTnd: number; quota: number }
> = {
  starter: { name: 'Starter', monthlyTnd: 19, annualTnd: 15, quota: 10000 },
  pro: { name: 'Pro', monthlyTnd: 49, annualTnd: 39, quota: 100000 },
  enterprise: { name: 'Enterprise', monthlyTnd: 149, annualTnd: 119, quota: 1000000 },
};

type TunisianPaymentMethod = 'd17' | 'flouci_cib' | 'virement' | 'carte_internationale';

const PAYMENT_METHODS: Array<{ id: TunisianPaymentMethod; label: string }> = [
  { id: 'd17', label: 'D17 / e-Dinar (La Poste)' },
  { id: 'flouci_cib', label: 'Flouci / Carte CIB' },
  { id: 'virement', label: 'Virement bancaire (Facture DT)' },
  { id: 'carte_internationale', label: 'Carte internationale' },
];

export default function TeamBillingView({
  workspace,
  members,
  auditLogs,
  role,
  userEmail,
}: TeamBillingViewProps) {
  const canAdmin = role === 'owner' || role === 'admin';

  // Team invite
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteName, setInviteName] = useState('');
  const [inviteRole, setInviteRole] = useState<WorkspaceRole>('editor');
  const [inviting, setInviting] = useState(false);

  // SSO SAML
  const [ssoEnabled, setSsoEnabled] = useState(workspace.ssoEnabled);
  const [ssoDomain, setSsoDomain] = useState(workspace.ssoDomain);
  const [savingSso, setSavingSso] = useState(false);
  const [ssoSaved, setSsoSaved] = useState('');

  // Billing
  const [billingCycle, setBillingCycle] = useState<BillingCycle>(workspace.billingCycle);
  const [paymentMethod, setPaymentMethod] = useState<TunisianPaymentMethod>('d17');
  const [checkingOut, setCheckingOut] = useState<PlanTier | null>(null);
  const [simulatingWebhook, setSimulatingWebhook] = useState(false);
  const [billingNotice, setBillingNotice] = useState('');

  const updateWorkspaceFields = async (patch: Record<string, unknown>) => {
    const path = `workspaces/${workspace.id}`;
    try {
      await updateDoc(doc(db, 'workspaces', workspace.id), {
        name: workspace.name,
        plan: workspace.plan,
        billingCycle: workspace.billingCycle,
        billingStatus: workspace.billingStatus,
        ssoEnabled: workspace.ssoEnabled,
        ssoDomain: workspace.ssoDomain,
        messageQuota: workspace.messageQuota,
        messagesUsed: workspace.messagesUsed,
        ...patch,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  };

  const handleInviteMember = async (e: FormEvent) => {
    e.preventDefault();
    const cleanEmail = inviteEmail.trim().toLowerCase();
    if (!canAdmin || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail) || inviting) return;
    setInviting(true);
    const memberId = `mem_${cleanEmail.replace(/[^a-z0-9]/g, '_').slice(0, 48)}`;
    const path = `workspaces/${workspace.id}/members/${memberId}`;
    try {
      await setDoc(doc(db, 'workspaces', workspace.id, 'members', memberId), {
        uid: memberId,
        workspaceOwnerId: workspace.ownerId,
        email: cleanEmail,
        displayName: inviteName.trim() || cleanEmail.split('@')[0],
        role: inviteRole,
        status: 'invited',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      void recordAuditLog({
        workspaceId: workspace.id,
        ownerId: workspace.ownerId,
        actorEmail: userEmail,
        action: 'team.invited',
        target: cleanEmail,
        details: `Membre invité avec le rôle ${inviteRole}`,
      });
      setInviteEmail('');
      setInviteName('');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, path);
    } finally {
      setInviting(false);
    }
  };

  const handleChangeMemberRole = async (m: WorkspaceMember, nextRole: WorkspaceRole) => {
    if (!canAdmin || m.role === 'owner') return;
    const path = `workspaces/${workspace.id}/members/${m.id}`;
    try {
      await updateDoc(doc(db, 'workspaces', workspace.id, 'members', m.id), {
        uid: m.uid,
        workspaceOwnerId: m.workspaceOwnerId,
        email: m.email,
        displayName: m.displayName,
        role: nextRole,
        status: m.status,
        updatedAt: serverTimestamp(),
      });
      void recordAuditLog({
        workspaceId: workspace.id,
        ownerId: workspace.ownerId,
        actorEmail: userEmail,
        action: 'team.role_changed',
        target: m.email,
        details: `Rôle modifié : ${m.role} → ${nextRole}`,
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  };

  const handleRemoveMember = async (m: WorkspaceMember) => {
    if (!canAdmin || m.role === 'owner') return;
    const path = `workspaces/${workspace.id}/members/${m.id}`;
    try {
      await deleteDoc(doc(db, 'workspaces', workspace.id, 'members', m.id));
      void recordAuditLog({
        workspaceId: workspace.id,
        ownerId: workspace.ownerId,
        actorEmail: userEmail,
        action: 'team.removed',
        target: m.email,
        details: `Accès révoqué pour ${m.displayName}`,
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, path);
    }
  };

  const handleSaveSso = async (e: FormEvent) => {
    e.preventDefault();
    if (!canAdmin) return;
    setSavingSso(true);
    setSsoSaved('');
    try {
      await updateWorkspaceFields({
        ssoEnabled,
        ssoDomain: ssoDomain.trim().slice(0, 120),
      });
      void recordAuditLog({
        workspaceId: workspace.id,
        ownerId: workspace.ownerId,
        actorEmail: userEmail,
        action: 'security.sso_updated',
        target: ssoDomain.trim() || workspace.name,
        details: ssoEnabled ? `SSO SAML activé (${ssoDomain.trim()})` : 'SSO SAML désactivé',
      });
      setSsoSaved('Configuration SSO SAML enregistrée.');
      window.setTimeout(() => setSsoSaved(''), 2400);
    } finally {
      setSavingSso(false);
    }
  };

  const handleSelectPlan = async (plan: PlanTier) => {
    if (!canAdmin) return;
    setCheckingOut(plan);
    setBillingNotice('');
    try {
      const res = await fetch('/api/billing/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          plan,
          billingCycle,
          paymentMethod,
          workspaceId: workspace.id,
          userEmail,
        }),
      });
      const data = (await res.json()) as {
        mode?: 'stripe' | 'sandbox';
        checkoutUrl?: string;
        quota?: number;
        message?: string;
        error?: string;
      };
      if (!res.ok) {
        setBillingNotice(data.error || 'Erreur lors de la mise à jour du forfait.');
        return;
      }
      if (data.mode === 'stripe' && data.checkoutUrl) {
        window.location.assign(data.checkoutUrl);
        return;
      }

      await updateWorkspaceFields({
        plan,
        billingCycle,
        billingStatus: 'active',
        messageQuota: PLAN_DETAILS[plan].quota,
      });
      void recordAuditLog({
        workspaceId: workspace.id,
        ownerId: workspace.ownerId,
        actorEmail: userEmail,
        action: 'billing.plan_changed',
        target: plan.toUpperCase(),
        details: `Forfait ${PLAN_DETAILS[plan].name} (${billingCycle}) activé`,
      });
      setBillingNotice(data.message || `Forfait ${PLAN_DETAILS[plan].name} activé.`);
    } finally {
      setCheckingOut(null);
    }
  };

  const handleSimulateStripeWebhook = async () => {
    if (!canAdmin || simulatingWebhook) return;
    setSimulatingWebhook(true);
    setBillingNotice('');
    const targetPlan: PlanTier = workspace.plan === 'starter' ? 'pro' : workspace.plan;
    try {
      const res = await fetch('/api/billing/webhook', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'checkout.session.completed',
          data: {
            object: {
              metadata: {
                workspaceId: workspace.id,
                plan: targetPlan,
                billingCycle,
              },
              status: 'complete',
            },
          },
        }),
      });
      const data = (await res.json()) as {
        received?: boolean;
        plan?: PlanTier;
        messageQuota?: number;
        error?: string;
      };
      if (!res.ok || !data.received) {
        setBillingNotice(data.error || 'Échec du webhook Stripe Sandbox.');
        return;
      }
      const nextPlan = data.plan || targetPlan;
      await updateWorkspaceFields({
        plan: nextPlan,
        billingCycle,
        billingStatus: 'active',
        messageQuota: data.messageQuota || PLAN_DETAILS[nextPlan].quota,
      });
      void recordAuditLog({
        workspaceId: workspace.id,
        ownerId: workspace.ownerId,
        actorEmail: userEmail,
        action: 'billing.stripe_webhook_sandbox',
        target: nextPlan.toUpperCase(),
        details: `Webhook Stripe checkout.session.completed traité (${(data.messageQuota || PLAN_DETAILS[nextPlan].quota).toLocaleString('fr-FR')} msg/mois)`,
      });
      setBillingNotice(
        `Webhook Stripe traité : forfait ${nextPlan.toUpperCase()} actif (${(data.messageQuota || PLAN_DETAILS[nextPlan].quota).toLocaleString('fr-FR')} msg/mois).`
      );
    } catch {
      setBillingNotice('Erreur réseau vers /api/billing/webhook.');
    } finally {
      setSimulatingWebhook(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Billing & Plans */}
      <div className="glass-card rounded-2xl p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <CreditCard className="h-5 w-5 text-cyan-600 dark:text-cyan-400" />
            <div>
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Abonnement &amp; Facturation ({workspace.plan.toUpperCase()})
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Statut : {workspace.billingStatus} · Quota :{' '}
                {workspace.messageQuota.toLocaleString('fr-FR')} messages/mois
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {canAdmin && (
              <button
                type="button"
                disabled={simulatingWebhook}
                onClick={handleSimulateStripeWebhook}
                className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-500/40 bg-cyan-500/10 px-3 py-1.5 text-xs font-semibold text-cyan-700 hover:bg-cyan-500/20 disabled:opacity-50 dark:text-cyan-300"
              >
                <Webhook className="h-3.5 w-3.5" />
                <span>
                  {simulatingWebhook ? 'Confirmation…' : 'Simuler paiement TND (Sandbox)'}
                </span>
              </button>
            )}
            <div className="flex gap-1 rounded-xl border border-slate-300 bg-white p-1 dark:border-white/15 dark:bg-white/5">
              <button
                type="button"
                onClick={() => setBillingCycle('monthly')}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                  billingCycle === 'monthly' ? 'bg-violet-600 text-white' : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                Mensuel
              </button>
              <button
                type="button"
                onClick={() => setBillingCycle('annual')}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                  billingCycle === 'annual' ? 'bg-violet-600 text-white' : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                Annuel (-20 %)
              </button>
            </div>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/80 px-4 py-3 dark:border-white/10 dark:bg-white/[0.03]">
          <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
            Moyen de paiement en Tunisie :
          </span>
          <div className="flex flex-wrap gap-2">
            {PAYMENT_METHODS.map((pm) => (
              <button
                key={pm.id}
                type="button"
                onClick={() => setPaymentMethod(pm.id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  paymentMethod === pm.id
                    ? 'bg-cyan-600 text-white'
                    : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 dark:border-white/15 dark:bg-slate-900 dark:text-slate-300'
                }`}
              >
                {pm.label}
              </button>
            ))}
          </div>
        </div>

        {billingNotice && (
          <p className="mt-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
            {billingNotice}
          </p>
        )}

        <div className="mt-5 grid gap-4 md:grid-cols-3">
          {(['starter', 'pro', 'enterprise'] as const).map((tier) => {
            const p = PLAN_DETAILS[tier];
            const isCurrent = workspace.plan === tier && workspace.billingCycle === billingCycle;
            const price = billingCycle === 'annual' ? p.annualTnd : p.monthlyTnd;
            return (
              <div
                key={tier}
                className={`rounded-2xl border p-5 ${
                  workspace.plan === tier
                    ? 'border-cyan-500 bg-cyan-500/5'
                    : 'border-slate-200 bg-white/70 dark:border-white/10 dark:bg-white/[0.02]'
                }`}
              >
                <p className="font-display text-sm font-bold text-slate-900 dark:text-white">
                  {p.name}
                </p>
                <p className="mt-2 font-display text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
                  {price} DT <span className="text-xs font-normal text-slate-500">/ mois</span>
                </p>
                {billingCycle === 'annual' && (
                  <p className="mt-0.5 text-[11px] text-cyan-700 dark:text-cyan-300 tabular-nums">
                    Soit {(price * 12).toLocaleString('fr-FR')} DT / an
                  </p>
                )}
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  {p.quota.toLocaleString('fr-FR')} messages inclus
                </p>
                <button
                  type="button"
                  disabled={!canAdmin || isCurrent || checkingOut === tier}
                  onClick={() => handleSelectPlan(tier)}
                  className={`mt-4 w-full rounded-xl py-2.5 text-xs font-semibold transition ${
                    isCurrent
                      ? 'border border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                      : 'bg-gradient-to-r from-violet-600 to-cyan-500 text-white'
                  }`}
                >
                  {isCurrent
                    ? 'Forfait actif'
                    : checkingOut === tier
                      ? 'Activation…'
                      : 'Choisir ce forfait'}
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* Team RBAC + SSO SAML */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="glass-card rounded-2xl p-6 lg:col-span-7">
          <div className="flex items-center gap-2">
            <Users className="h-5 w-5 text-violet-600 dark:text-violet-400" />
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Équipe &amp; Contrôle d’accès (RBAC)
            </h3>
          </div>

          {canAdmin && (
            <form onSubmit={handleInviteMember} className="mt-4 grid gap-2 sm:grid-cols-4">
              <input
                type="email"
                required
                value={inviteEmail}
                onChange={(e) => setInviteEmail(e.target.value)}
                placeholder="collegue@entreprise.com"
                className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 dark:border-white/15 dark:bg-slate-950 dark:text-white sm:col-span-2"
              />
              <select
                value={inviteRole}
                onChange={(e) => setInviteRole(e.target.value as WorkspaceRole)}
                className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 dark:border-white/15 dark:bg-slate-950 dark:text-white"
              >
                <option value="admin">Admin</option>
                <option value="editor">Editor</option>
                <option value="viewer">Viewer</option>
              </select>
              <button
                type="submit"
                disabled={inviting}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-violet-600 px-3 py-2 text-xs font-semibold text-white"
              >
                <UserPlus className="h-3.5 w-3.5" />
                <span>Inviter</span>
              </button>
            </form>
          )}

          <div className="mt-4 space-y-2.5">
            {members.map((m) => (
              <div
                key={m.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white/80 px-4 py-3 dark:border-white/10 dark:bg-white/[0.03]"
              >
                <div>
                  <p className="text-xs font-bold text-slate-900 dark:text-white">
                    {m.displayName} · <span className="font-normal text-slate-500">{m.status}</span>
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">{m.email}</p>
                </div>

                <div className="flex items-center gap-2">
                  {m.role === 'owner' || !canAdmin ? (
                    <span className="rounded-lg bg-violet-500/15 px-2.5 py-1 text-xs font-semibold capitalize text-violet-700 dark:text-violet-300">
                      {m.role}
                    </span>
                  ) : (
                    <>
                      <select
                        value={m.role}
                        onChange={(e) => handleChangeMemberRole(m, e.target.value as WorkspaceRole)}
                        className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs text-slate-800 dark:border-white/15 dark:bg-slate-950 dark:text-slate-200"
                      >
                        <option value="admin">admin</option>
                        <option value="editor">editor</option>
                        <option value="viewer">viewer</option>
                      </select>
                      <button
                        type="button"
                        onClick={() => handleRemoveMember(m)}
                        aria-label="Retirer le membre"
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-500/10 hover:text-rose-500"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* SSO SAML */}
        <div className="glass-card rounded-2xl p-6 lg:col-span-5">
          <div className="flex items-center gap-2">
            <Shield className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Sécurité &amp; SSO SAML 2.0
            </h3>
          </div>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Restreignez l’accès à votre fournisseur d’identité Okta, Entra ID ou Google Workspace.
          </p>

          <form onSubmit={handleSaveSso} className="mt-4 space-y-4">
            <label className="flex items-center justify-between rounded-xl border border-slate-200 bg-white/70 px-4 py-3 text-xs font-semibold text-slate-800 dark:border-white/10 dark:bg-white/[0.03] dark:text-slate-200">
              <span>Exiger SSO SAML sur l’espace</span>
              <input
                type="checkbox"
                disabled={!canAdmin}
                checked={ssoEnabled}
                onChange={(e) => setSsoEnabled(e.target.checked)}
                className="h-4 w-4 accent-violet-600"
              />
            </label>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Domaine SAML / IdP vérifié
              </label>
              <input
                type="text"
                disabled={!canAdmin}
                value={ssoDomain}
                onChange={(e) => setSsoDomain(e.target.value)}
                placeholder="sso.votre-entreprise.com"
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-xs text-slate-900 dark:border-white/15 dark:bg-slate-950 dark:text-white"
              />
            </div>

            {ssoSaved && (
              <p className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                {ssoSaved}
              </p>
            )}

            <button
              type="submit"
              disabled={!canAdmin || savingSso}
              className="w-full rounded-xl bg-gradient-to-r from-violet-600 to-cyan-500 py-2.5 text-xs font-semibold text-white disabled:opacity-50"
            >
              {savingSso ? 'Enregistrement…' : 'Enregistrer la politique SSO'}
            </button>
          </form>
        </div>
      </div>

      {/* Immutable Audit Log */}
      <div className="glass-card rounded-2xl p-6">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Activity className="h-5 w-5 text-cyan-600 dark:text-cyan-400" />
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Journal d’audit sécurité &amp; équipe ({auditLogs.length})
            </h3>
          </div>
          <span className="font-mono text-[11px] text-slate-500">Immuable · Firestore</span>
        </div>

        <div className="mt-4 max-h-64 space-y-2 overflow-y-auto">
          {auditLogs.length === 0 ? (
            <p className="text-xs text-slate-500">
              Aucune action enregistrée pour le moment. Les opérations sur les agents, clés API, RAG, SSO et facturation apparaîtront ici.
            </p>
          ) : (
            auditLogs.map((log) => {
              const ts = (log.createdAt as { toDate?: () => Date } | undefined)?.toDate?.();
              return (
                <div
                  key={log.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white/80 px-4 py-2.5 text-xs dark:border-white/10 dark:bg-white/[0.03]"
                >
                  <div className="min-w-0 flex-1">
                    <span className="rounded bg-violet-500/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-violet-700 dark:text-violet-300">
                      {log.action}
                    </span>{' '}
                    <span className="font-semibold text-slate-900 dark:text-white">
                      {log.target}
                    </span>
                    <p className="mt-0.5 truncate text-[11px] text-slate-500 dark:text-slate-400">
                      {log.details}
                    </p>
                  </div>
                  <div className="text-right font-mono text-[10px] text-slate-500">
                    <p>{log.actorEmail}</p>
                    {ts && <p>{ts.toLocaleString('fr-FR')}</p>}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
