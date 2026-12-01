import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  BarChart3,
  BookOpen,
  Inbox,
  KeyRound,
  LogIn,
  LogOut,
  Menu,
  Radio,
  Users,
  Workflow,
  X,
} from 'lucide-react';
import {
  collection,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { PLATFORM_NAME } from '../../config/platform';
import { useAuth } from '../../contexts/AuthContext';
import type { ThemeMode } from '../../hooks/useTheme';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import type {
  Agent,
  ApiKeyMeta,
  AuditLogEntry,
  ChannelConfig,
  Conversation,
  KnowledgeChunk,
  KnowledgeDoc,
} from '../../types/saas';
import LanguageSwitcher from '../ui/LanguageSwitcher';
import ThemeToggle from '../ui/ThemeToggle';
import AnalyticsView from './AnalyticsView';
import ChannelsWebhooksView from './ChannelsWebhooksView';
import DevelopersApiView from './DevelopersApiView';
import FlowBuilderView from './FlowBuilderView';
import InboxView from './InboxView';
import KnowledgeBaseView from './KnowledgeBaseView';
import TeamBillingView from './TeamBillingView';

export type StudioTab =
  | 'analytics'
  | 'builder'
  | 'knowledge'
  | 'inbox'
  | 'channels'
  | 'developers'
  | 'team';

interface StudioShellProps {
  onExitStudio: () => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
}

const NAV_ITEMS: Array<{ id: StudioTab; label: string; icon: typeof BarChart3 }> = [
  { id: 'analytics', label: 'Analytics & Vue globale', icon: BarChart3 },
  { id: 'builder', label: 'Studio No-Code', icon: Workflow },
  { id: 'knowledge', label: 'Base RAG & Documents', icon: BookOpen },
  { id: 'inbox', label: 'Boîte unifiée', icon: Inbox },
  { id: 'channels', label: 'Canaux, Widget & Webhooks', icon: Radio },
  { id: 'developers', label: 'API REST & Clés', icon: KeyRound },
  { id: 'team', label: 'Équipe, Audit & Billing', icon: Users },
];

export default function StudioShell({
  onExitStudio,
  theme,
  onToggleTheme,
}: StudioShellProps) {
  const {
    user,
    activeWorkspace,
    members,
    currentRole,
    loading,
    authError,
    signInWithGoogle,
    signOutUser,
  } = useAuth();

  const [activeTab, setActiveTab] = useState<StudioTab>('analytics');
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const [agents, setAgents] = useState<Agent[]>([]);
  const [docs, setDocs] = useState<KnowledgeDoc[]>([]);
  const [chunks, setChunks] = useState<KnowledgeChunk[]>([]);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [channels, setChannels] = useState<ChannelConfig[]>([]);
  const [apiKeys, setApiKeys] = useState<ApiKeyMeta[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);

  // Subscribe to workspace subcollections with explicit ownerId filter matching firestore.rules
  useEffect(() => {
    if (!user || !activeWorkspace) return;
    const wsId = activeWorkspace.id;
    const ownerId = activeWorkspace.ownerId;

    const unsubAgents = onSnapshot(
      query(collection(db, 'workspaces', wsId, 'agents'), where('ownerId', '==', ownerId)),
      (snap) => setAgents(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Agent, 'id'>) }))),
      (err) => handleFirestoreError(err, OperationType.LIST, `workspaces/${wsId}/agents`)
    );

    const unsubDocs = onSnapshot(
      query(collection(db, 'workspaces', wsId, 'knowledgeDocs'), where('ownerId', '==', ownerId)),
      (snap) =>
        setDocs(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<KnowledgeDoc, 'id'>) }))),
      (err) => handleFirestoreError(err, OperationType.LIST, `workspaces/${wsId}/knowledgeDocs`)
    );

    const unsubConvs = onSnapshot(
      query(collection(db, 'workspaces', wsId, 'conversations'), where('ownerId', '==', ownerId)),
      (snap) =>
        setConversations(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Conversation, 'id'>) }))
        ),
      (err) => handleFirestoreError(err, OperationType.LIST, `workspaces/${wsId}/conversations`)
    );

    const unsubChannels = onSnapshot(
      query(collection(db, 'workspaces', wsId, 'channels'), where('ownerId', '==', ownerId)),
      (snap) =>
        setChannels(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ChannelConfig, 'id'>) }))
        ),
      (err) => handleFirestoreError(err, OperationType.LIST, `workspaces/${wsId}/channels`)
    );

    const unsubKeys = onSnapshot(
      query(collection(db, 'workspaces', wsId, 'apiKeys'), where('ownerId', '==', ownerId)),
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ApiKeyMeta, 'id'>) }));
        setApiKeys(list);
        if (list.length > 0) {
          void fetch('/api/keys/register', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              keys: list.map((k) => ({
                keyHash: k.keyHash,
                workspaceId: wsId,
                label: k.name,
                createdAt: new Date().toISOString(),
              })),
            }),
          });
        }
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `workspaces/${wsId}/apiKeys`)
    );

    const unsubAudit = onSnapshot(
      query(collection(db, 'workspaces', wsId, 'auditLogs'), where('ownerId', '==', ownerId)),
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<AuditLogEntry, 'id'>),
        }));
        list.sort((a, b) => {
          const ta = (a.createdAt as { toMillis?: () => number } | undefined)?.toMillis?.() ?? 0;
          const tb = (b.createdAt as { toMillis?: () => number } | undefined)?.toMillis?.() ?? 0;
          return tb - ta;
        });
        setAuditLogs(list.slice(0, 50));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `workspaces/${wsId}/auditLogs`)
    );

    return () => {
      unsubAgents();
      unsubDocs();
      unsubConvs();
      unsubChannels();
      unsubKeys();
      unsubAudit();
    };
  }, [user, activeWorkspace?.id, activeWorkspace?.ownerId]);

  // Subscribe to chunks of indexed knowledge documents
  useEffect(() => {
    if (!user || !activeWorkspace || docs.length === 0) {
      setChunks([]);
      return;
    }
    const wsId = activeWorkspace.id;
    const ownerId = activeWorkspace.ownerId;
    const chunkMap = new Map<string, KnowledgeChunk[]>();

    const unsubs = docs.map((d) =>
      onSnapshot(
        query(
          collection(db, 'workspaces', wsId, 'knowledgeDocs', d.id, 'chunks'),
          where('ownerId', '==', ownerId)
        ),
        (snap) => {
          chunkMap.set(
            d.id,
            snap.docs.map((c) => ({
              id: c.id,
              docId: d.id,
              docTitle: d.title,
              ...(c.data() as Omit<KnowledgeChunk, 'id' | 'docId'>),
            }))
          );
          setChunks(Array.from(chunkMap.values()).flat());
        },
        (err) =>
          handleFirestoreError(
            err,
            OperationType.LIST,
            `workspaces/${wsId}/knowledgeDocs/${d.id}/chunks`
          )
      )
    );

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [user, activeWorkspace?.id, docs.map((d) => d.id).join(',')]);

  // Sync workspace runtime (agents, RAG chunks, quota/plan) to server so embed.js, /api/v1, and inbound webhooks execute real config
  useEffect(() => {
    if (!user || !activeWorkspace) return;
    void fetch('/api/workspace/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        workspaceId: activeWorkspace.id,
        ownerId: activeWorkspace.ownerId,
        plan: activeWorkspace.plan,
        billingCycle: activeWorkspace.billingCycle,
        billingStatus: activeWorkspace.billingStatus,
        messageQuota: activeWorkspace.messageQuota,
        messagesUsed: activeWorkspace.messagesUsed,
        agents: agents.map((a) => ({
          id: a.id,
          name: a.name,
          systemPrompt: a.systemPrompt,
          defaultLanguage: a.defaultLanguage,
          channels: a.channels,
          flowNodes: a.flowNodes,
          flowEdges: a.flowEdges,
        })),
        chunks: chunks.map((c) => ({
          docTitle: docs.find((d) => d.id === c.docId)?.title || c.docTitle || 'Document',
          text: c.text,
          embedding: c.embedding,
        })),
      }),
    }).catch(() => {});
  }, [
    user,
    activeWorkspace?.id,
    activeWorkspace?.plan,
    activeWorkspace?.messageQuota,
    activeWorkspace?.messagesUsed,
    agents,
    chunks,
    docs,
  ]);

  // Periodically pull live inbound conversations from WhatsApp/Telegram/Slack/Widget & sync server-tracked quota into Firestore
  useEffect(() => {
    if (!user || !activeWorkspace) return;
    const wsId = activeWorkspace.id;
    const ownerId = activeWorkspace.ownerId;
    const canWrite = currentRole === 'owner' || currentRole === 'admin' || currentRole === 'editor';

    const syncInboundAndQuota = async () => {
      if (!canWrite) return;
      try {
        const res = await fetch(`/api/webhooks/inbound/events?workspaceId=${encodeURIComponent(wsId)}`);
        if (res.ok) {
          const data = (await res.json()) as {
            events?: Array<{
              id: string;
              agentId: string;
              channel: 'web' | 'whatsapp' | 'slack' | 'messenger' | 'telegram';
              visitorName: string;
              userMessage: string;
              botReply: string;
              language: string;
              latencyMs: number;
              handoffTriggered: boolean;
            }>;
          };
          const events = data.events || [];
          if (events.length > 0) {
            const batch = writeBatch(db);
            const ts = serverTimestamp();
            const ackIds: string[] = [];

            for (const ev of events) {
              const convId = `conv_${ev.id}`;
              batch.set(doc(db, 'workspaces', wsId, 'conversations', convId), {
                ownerId,
                agentId: ev.agentId || agents[0]?.id || 'agt_support_fr_ar',
                channel: ev.channel,
                visitorName: ev.visitorName.slice(0, 120),
                status: ev.handoffTriggered ? 'human_handoff' : 'bot_active',
                lastMessage: ev.botReply.slice(0, 500),
                messageCount: 2,
                csatScore: 5,
                createdAt: ts,
                updatedAt: ts,
              });
              batch.set(
                doc(db, 'workspaces', wsId, 'conversations', convId, 'messages', 'msg_user'),
                {
                  ownerId,
                  sender: 'user',
                  text: ev.userMessage.slice(0, 4000),
                  language: ev.language || 'FR',
                  latencyMs: 0,
                  createdAt: ts,
                }
              );
              batch.set(
                doc(db, 'workspaces', wsId, 'conversations', convId, 'messages', 'msg_bot'),
                {
                  ownerId,
                  sender: 'bot',
                  text: ev.botReply.slice(0, 4000),
                  language: ev.language || 'FR',
                  latencyMs: Math.min(120000, Math.max(0, ev.latencyMs || 180)),
                  createdAt: ts,
                }
              );
              ackIds.push(ev.id);
            }

            await batch.commit();
            await fetch('/api/webhooks/inbound/ack', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ workspaceId: wsId, ids: ackIds }),
            });
          }
        }

        // Pull server quota counter if incremented by REST API / Widget / Webhooks
        const usageRes = await fetch(`/api/workspace/usage?workspaceId=${encodeURIComponent(wsId)}`);
        if (usageRes.ok && (currentRole === 'owner' || currentRole === 'admin')) {
          const usageData = (await usageRes.json()) as {
            workspace?: {
              messagesUsed: number;
              plan: 'starter' | 'pro' | 'enterprise';
              billingStatus: 'trial' | 'active' | 'past_due';
              messageQuota: number;
            } | null;
          };
          const srv = usageData.workspace;
          if (
            srv &&
            (srv.messagesUsed > activeWorkspace.messagesUsed ||
              srv.plan !== activeWorkspace.plan ||
              srv.billingStatus !== activeWorkspace.billingStatus)
          ) {
            await updateDoc(doc(db, 'workspaces', wsId), {
              name: activeWorkspace.name,
              plan: srv.plan,
              billingCycle: activeWorkspace.billingCycle,
              billingStatus: srv.billingStatus,
              ssoEnabled: activeWorkspace.ssoEnabled,
              ssoDomain: activeWorkspace.ssoDomain,
              messageQuota: srv.messageQuota,
              messagesUsed: Math.max(srv.messagesUsed, activeWorkspace.messagesUsed),
              updatedAt: serverTimestamp(),
            });
          }
        }
      } catch {
        // Silent background sync
      }
    };

    void syncInboundAndQuota();
    const timer = window.setInterval(syncInboundAndQuota, 8000);
    return () => window.clearInterval(timer);
  }, [
    user,
    activeWorkspace?.id,
    activeWorkspace?.messagesUsed,
    activeWorkspace?.plan,
    activeWorkspace?.billingStatus,
    currentRole,
  ]);

  // Auth Gate when unauthenticated
  if (!user) {
    return (
      <div className="bg-grid-pattern flex min-h-screen flex-col items-center justify-center p-6">
        <div className="glass-card w-full max-w-md rounded-3xl p-8 text-center">
          <p className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            {PLATFORM_NAME} Studio
          </p>
          <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
            Connectez-vous avec Google pour accéder au constructeur visuel drag-and-drop, à la base RAG vectorielle, au widget 1-ligne, aux clés API et à la boîte de réception unifiée.
          </p>

          {authError && (
            <p className="mt-4 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-600 dark:text-rose-300">
              {authError}
            </p>
          )}

          <button
            type="button"
            disabled={loading}
            onClick={signInWithGoogle}
            className="mt-6 inline-flex w-full items-center justify-center gap-2.5 rounded-2xl bg-gradient-to-r from-violet-600 via-blue-600 to-cyan-500 px-6 py-3.5 text-sm font-semibold text-white shadow-lg shadow-violet-600/25 transition hover:brightness-110 disabled:opacity-50"
          >
            <LogIn className="h-4 w-4" />
            <span>{loading ? 'Chargement…' : 'Continuer avec Google'}</span>
          </button>

          <button
            type="button"
            onClick={onExitStudio}
            className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Retour au site vitrine</span>
          </button>
        </div>
      </div>
    );
  }

  if (!activeWorkspace) {
    return (
      <div className="flex min-h-screen items-center justify-center text-sm text-slate-500">
        Initialisation de votre espace Studio…
      </div>
    );
  }

  const activeNavLabel = NAV_ITEMS.find((n) => n.id === activeTab)?.label || 'Studio';
  const actorEmail = user.email || 'user@synapseflow.io';

  return (
    <div className="bg-grid-pattern flex min-h-screen">
      {/* Sidebar Desktop */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-64 flex-col justify-between border-r border-slate-200 bg-white/95 p-4 transition-transform dark:border-white/10 dark:bg-[#070913]/95 lg:static lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div>
          <div className="flex items-center justify-between px-2 py-2">
            <span className="font-display text-lg font-bold text-slate-900 dark:text-white">
              {PLATFORM_NAME}
            </span>
            <button
              type="button"
              onClick={() => setSidebarOpen(false)}
              className="rounded-lg p-1.5 text-slate-500 lg:hidden"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-white/10 dark:bg-white/[0.03]">
            <p className="truncate text-xs font-bold text-slate-900 dark:text-white">
              {activeWorkspace.name}
            </p>
            <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
              Plan {activeWorkspace.plan.toUpperCase()} · Rôle : {currentRole}
            </p>
          </div>

          <nav className="mt-5 space-y-1">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(item.id);
                    setSidebarOpen(false);
                  }}
                  className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-xs font-semibold transition ${
                    active
                      ? 'bg-gradient-to-r from-violet-600 to-cyan-500 text-white shadow-md shadow-violet-600/20'
                      : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/5'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="space-y-2 border-t border-slate-200 pt-4 dark:border-white/10">
          <button
            type="button"
            onClick={onExitStudio}
            className="flex w-full items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-white/10 dark:text-slate-200 dark:hover:bg-white/5"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Retour au site</span>
          </button>

          <button
            type="button"
            onClick={signOutUser}
            className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-500/10 dark:text-rose-400"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Déconnexion ({user.email?.split('@')[0]})</span>
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 bg-[#F6F8FC]/92 px-4 py-3.5 dark:border-white/10 dark:bg-[#05050A]/92 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Ouvrir le menu Studio"
              className="rounded-lg p-2 text-slate-700 hover:bg-slate-200/70 dark:text-slate-200 dark:hover:bg-white/10 lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div>
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                {activeWorkspace.name} / Studio
              </p>
              <h1 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                {activeNavLabel}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <LanguageSwitcher variant="inline" />
            <ThemeToggle theme={theme} onToggle={onToggleTheme} variant="inline" />
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6">
          {activeTab === 'analytics' && (
            <AnalyticsView
              workspace={activeWorkspace}
              agents={agents}
              knowledgeDocs={docs}
              conversations={conversations}
              channels={channels}
              auditLogs={auditLogs}
              onNavigateTab={(t) => setActiveTab(t)}
            />
          )}
          {activeTab === 'builder' && (
            <FlowBuilderView
              workspaceId={activeWorkspace.id}
              ownerId={activeWorkspace.ownerId}
              actorEmail={actorEmail}
              agents={agents}
              docs={docs}
              chunks={chunks}
              role={currentRole}
            />
          )}
          {activeTab === 'knowledge' && (
            <KnowledgeBaseView
              workspaceId={activeWorkspace.id}
              ownerId={activeWorkspace.ownerId}
              actorEmail={actorEmail}
              agents={agents}
              docs={docs}
              chunks={chunks}
              role={currentRole}
            />
          )}
          {activeTab === 'inbox' && (
            <InboxView
              workspaceId={activeWorkspace.id}
              ownerId={activeWorkspace.ownerId}
              actorEmail={actorEmail}
              agents={agents}
              conversations={conversations}
              docs={docs}
              chunks={chunks}
              role={currentRole}
            />
          )}
          {activeTab === 'channels' && (
            <ChannelsWebhooksView
              workspaceId={activeWorkspace.id}
              ownerId={activeWorkspace.ownerId}
              actorEmail={actorEmail}
              agents={agents}
              channels={channels}
              role={currentRole}
            />
          )}
          {activeTab === 'developers' && (
            <DevelopersApiView
              workspaceId={activeWorkspace.id}
              ownerId={activeWorkspace.ownerId}
              actorEmail={actorEmail}
              agents={agents}
              apiKeys={apiKeys}
              role={currentRole}
            />
          )}
          {activeTab === 'team' && (
            <TeamBillingView
              workspace={activeWorkspace}
              members={members}
              auditLogs={auditLogs}
              role={currentRole}
              userEmail={actorEmail}
            />
          )}
        </main>
      </div>
    </div>
  );
}
