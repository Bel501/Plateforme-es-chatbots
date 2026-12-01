import { useEffect, useRef, useState, type PointerEvent } from 'react';
import {
  Bot,
  BookOpen,
  CheckCircle2,
  GitBranch,
  Link2,
  MessageCircle,
  Play,
  Plus,
  Save,
  Send,
  Trash2,
  UserCheck,
  Webhook,
  Zap,
} from 'lucide-react';
import { deleteDoc, doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { recordAuditLog } from '../../lib/audit';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import type {
  Agent,
  FlowEdge,
  FlowNode,
  FlowNodeKind,
  FlowTraceStep,
  KnowledgeChunk,
  KnowledgeDoc,
  RagCitation,
  WorkspaceRole,
} from '../../types/saas';

interface FlowBuilderViewProps {
  workspaceId: string;
  ownerId: string;
  actorEmail: string;
  agents: Agent[];
  docs: KnowledgeDoc[];
  chunks: KnowledgeChunk[];
  role: WorkspaceRole;
}

const NODE_PALETTE: Array<{
  kind: FlowNodeKind;
  label: string;
  subtitle: string;
  defaultConfig: string;
  color: string;
}> = [
  {
    kind: 'trigger',
    label: 'Déclencheur',
    subtitle: 'Web · WhatsApp · Slack',
    defaultConfig: 'Démarre dès réception d’un message client.',
    color: 'border-cyan-500/50 bg-cyan-500/10 text-cyan-700 dark:text-cyan-300',
  },
  {
    kind: 'intent',
    label: 'Intention NLP',
    subtitle: 'FR / AR / EN',
    defaultConfig: 'Classifie la demande et détecte l’urgence.',
    color: 'border-violet-500/50 bg-violet-500/10 text-violet-700 dark:text-violet-300',
  },
  {
    kind: 'rag',
    label: 'Recherche RAG',
    subtitle: 'Embeddings Gemini',
    defaultConfig: 'Recherche les passages les plus pertinents.',
    color: 'border-blue-500/50 bg-blue-500/10 text-blue-700 dark:text-blue-300',
  },
  {
    kind: 'condition',
    label: 'Condition',
    subtitle: 'Branchement logique',
    defaultConfig: 'Si confiance < 0.72 -> Transfert humain.',
    color: 'border-amber-500/50 bg-amber-500/10 text-amber-700 dark:text-amber-300',
  },
  {
    kind: 'webhook',
    label: 'Webhook API',
    subtitle: 'CRM / ERP / Shopify',
    defaultConfig: 'POST https://api.votre-erp.com/orders',
    color: 'border-indigo-500/50 bg-indigo-500/10 text-indigo-700 dark:text-indigo-300',
  },
  {
    kind: 'handoff',
    label: 'Transfert Humain',
    subtitle: 'Boîte unifiée / Slack',
    defaultConfig: 'Escalade vers un conseiller avec résumé.',
    color: 'border-rose-500/50 bg-rose-500/10 text-rose-700 dark:text-rose-300',
  },
  {
    kind: 'response',
    label: 'Réponse IA',
    subtitle: 'Sortie client',
    defaultConfig: 'Génère la réponse finale sourcée.',
    color: 'border-emerald-500/50 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
  },
];

function getNodeIcon(kind: FlowNodeKind) {
  switch (kind) {
    case 'trigger':
      return Zap;
    case 'intent':
      return Bot;
    case 'rag':
      return BookOpen;
    case 'condition':
      return GitBranch;
    case 'webhook':
      return Webhook;
    case 'handoff':
      return UserCheck;
    default:
      return MessageCircle;
  }
}

export default function FlowBuilderView({
  workspaceId,
  ownerId,
  actorEmail,
  agents,
  docs,
  chunks,
  role,
}: FlowBuilderViewProps) {
  const canEdit = role === 'owner' || role === 'admin' || role === 'editor';
  const canAdmin = role === 'owner' || role === 'admin';

  const [selectedAgentId, setSelectedAgentId] = useState(agents[0]?.id || '');
  const activeAgent = agents.find((a) => a.id === selectedAgentId) || agents[0] || null;

  const [agentName, setAgentName] = useState('');
  const [defaultLanguage, setDefaultLanguage] = useState<'auto' | 'fr' | 'ar' | 'en'>('auto');
  const [systemPrompt, setSystemPrompt] = useState('');
  const [nodes, setNodes] = useState<FlowNode[]>([]);
  const [edges, setEdges] = useState<FlowEdge[]>([]);
  const [selectedNodeId, setSelectedNodeId] = useState<string>('');
  const [connectFromId, setConnectFromId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveNotice, setSaveNotice] = useState('');

  // Multi-agent creator
  const [showNewAgentForm, setShowNewAgentForm] = useState(false);
  const [newAgentName, setNewAgentName] = useState('');
  const [newAgentDesc, setNewAgentDesc] = useState('');
  const [creatingAgent, setCreatingAgent] = useState(false);

  // Live workflow test drawer state
  const [testInput, setTestInput] = useState('');
  const [testReply, setTestReply] = useState('');
  const [testTrace, setTestTrace] = useState<FlowTraceStep[]>([]);
  const [testCitations, setTestCitations] = useState<RagCitation[]>([]);
  const [testConfidence, setTestConfidence] = useState<number | null>(null);
  const [testLatency, setTestLatency] = useState<number | null>(null);
  const [testing, setTesting] = useState(false);

  const canvasRef = useRef<HTMLDivElement>(null);
  const dragStateRef = useRef<{
    nodeId: string;
    offsetX: number;
    offsetY: number;
  } | null>(null);

  useEffect(() => {
    if (activeAgent) {
      setSelectedAgentId(activeAgent.id);
      setAgentName(activeAgent.name);
      setDefaultLanguage(activeAgent.defaultLanguage || 'auto');
      setSystemPrompt(activeAgent.systemPrompt);
      setNodes(activeAgent.flowNodes || []);
      setEdges(activeAgent.flowEdges || []);
      setSelectedNodeId(activeAgent.flowNodes?.[0]?.id || '');
    }
  }, [activeAgent?.id]);

  const selectedNode = nodes.find((n) => n.id === selectedNodeId) || null;

  const handleNodePointerDown = (e: PointerEvent<HTMLDivElement>, node: FlowNode) => {
    e.stopPropagation();
    if (connectFromId) {
      if (
        connectFromId !== node.id &&
        !edges.some((ed) => ed.from === connectFromId && ed.to === node.id)
      ) {
        setEdges((prev) => [
          ...prev,
          { id: `e_${Date.now()}`, from: connectFromId, to: node.id },
        ]);
      }
      setConnectFromId(null);
      setSelectedNodeId(node.id);
      return;
    }

    setSelectedNodeId(node.id);
    if (!canEdit || !canvasRef.current) return;

    const rect = canvasRef.current.getBoundingClientRect();
    dragStateRef.current = {
      nodeId: node.id,
      offsetX: e.clientX - rect.left - node.x,
      offsetY: e.clientY - rect.top - node.y,
    };
    (e.currentTarget as HTMLDivElement).setPointerCapture(e.pointerId);
  };

  const handleCanvasPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const drag = dragStateRef.current;
    if (!drag || !canvasRef.current) return;
    const rect = canvasRef.current.getBoundingClientRect();
    const nx = Math.max(
      12,
      Math.min(rect.width - 196, Math.round(e.clientX - rect.left - drag.offsetX))
    );
    const ny = Math.max(
      12,
      Math.min(rect.height - 92, Math.round(e.clientY - rect.top - drag.offsetY))
    );
    setNodes((prev) => prev.map((n) => (n.id === drag.nodeId ? { ...n, x: nx, y: ny } : n)));
  };

  const handleCanvasPointerUp = () => {
    dragStateRef.current = null;
  };

  const addNode = (item: (typeof NODE_PALETTE)[number]) => {
    if (!canEdit || nodes.length >= 25) return;
    const newNode: FlowNode = {
      id: `node_${Date.now().toString(36)}`,
      kind: item.kind,
      label: item.label,
      subtitle: item.subtitle,
      x: 100 + ((nodes.length * 42) % 440),
      y: 70 + ((nodes.length * 36) % 240),
      configText: item.defaultConfig,
    };
    setNodes((prev) => [...prev, newNode]);
    setSelectedNodeId(newNode.id);
  };

  const deleteSelectedNode = () => {
    if (!canEdit || !selectedNode) return;
    setNodes((prev) => prev.filter((n) => n.id !== selectedNode.id));
    setEdges((prev) =>
      prev.filter((ed) => ed.from !== selectedNode.id && ed.to !== selectedNode.id)
    );
    setSelectedNodeId('');
  };

  const handleCreateAgent = async () => {
    const cleanName = newAgentName.trim();
    if (!canEdit || !cleanName || creatingAgent) return;
    setCreatingAgent(true);
    const newId = `agt_${Date.now().toString(36)}`;
    const starterNodes: FlowNode[] = [
      {
        id: 'n_trig',
        kind: 'trigger',
        label: 'Déclencheur',
        subtitle: 'Web · WhatsApp',
        x: 40,
        y: 120,
        configText: 'Détection automatique FR/AR/EN',
      },
      {
        id: 'n_rag',
        kind: 'rag',
        label: 'Recherche RAG',
        subtitle: 'Embeddings Gemini',
        x: 280,
        y: 120,
        configText: 'Top-4 chunks vectoriels',
      },
      {
        id: 'n_cond',
        kind: 'condition',
        label: 'Confiance > 72%',
        subtitle: 'Routage',
        x: 520,
        y: 120,
        configText: 'Si confiance < 0.72 -> Escalade',
      },
      {
        id: 'n_resp',
        kind: 'response',
        label: 'Réponse IA',
        subtitle: 'Sortie client',
        x: 760,
        y: 60,
        configText: 'Réponse claire et sourcée',
      },
      {
        id: 'n_hand',
        kind: 'handoff',
        label: 'Transfert Humain',
        subtitle: 'Boîte unifiée',
        x: 760,
        y: 220,
        configText: 'Escalade conseiller',
      },
    ];
    const starterEdges: FlowEdge[] = [
      { id: 'e1', from: 'n_trig', to: 'n_rag' },
      { id: 'e2', from: 'n_rag', to: 'n_cond' },
      { id: 'e3', from: 'n_cond', to: 'n_resp', label: 'Oui' },
      { id: 'e4', from: 'n_cond', to: 'n_hand', label: 'Escalade' },
    ];
    const ts = serverTimestamp();
    const path = `workspaces/${workspaceId}/agents/${newId}`;
    try {
      await setDoc(doc(db, 'workspaces', workspaceId, 'agents', newId), {
        ownerId,
        name: cleanName.slice(0, 120),
        description: (newAgentDesc.trim() || 'Agent spécialisé créé dans le Studio.').slice(0, 500),
        systemPrompt: `Tu es ${cleanName}. Réponds avec précision dans la langue du client (FR/AR/EN).`,
        defaultLanguage: 'auto',
        channels: ['web', 'whatsapp'],
        flowNodes: starterNodes,
        flowEdges: starterEdges,
        createdAt: ts,
        updatedAt: ts,
      });
      await recordAuditLog({
        workspaceId,
        ownerId,
        actorEmail,
        action: 'agent.created',
        target: cleanName,
        details: `Nouvel agent ${newId} créé avec 5 blocs`,
      });
      setSelectedAgentId(newId);
      setNewAgentName('');
      setNewAgentDesc('');
      setShowNewAgentForm(false);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, path);
    } finally {
      setCreatingAgent(false);
    }
  };

  const handleDeleteAgent = async () => {
    if (!activeAgent || !canAdmin || agents.length <= 1) return;
    const deletedName = activeAgent.name;
    const path = `workspaces/${workspaceId}/agents/${activeAgent.id}`;
    try {
      await deleteDoc(doc(db, 'workspaces', workspaceId, 'agents', activeAgent.id));
      await recordAuditLog({
        workspaceId,
        ownerId,
        actorEmail,
        action: 'agent.deleted',
        target: deletedName,
        details: `Agent ${activeAgent.id} supprimé`,
      });
      const next = agents.find((a) => a.id !== activeAgent.id);
      if (next) setSelectedAgentId(next.id);
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, path);
    }
  };

  const saveFlowToFirestore = async () => {
    if (!activeAgent || !canEdit) return;
    setSaving(true);
    setSaveNotice('');
    const path = `workspaces/${workspaceId}/agents/${activeAgent.id}`;
    try {
      await updateDoc(doc(db, 'workspaces', workspaceId, 'agents', activeAgent.id), {
        name: agentName.trim() || activeAgent.name,
        description: activeAgent.description,
        systemPrompt: systemPrompt.trim(),
        defaultLanguage,
        channels: activeAgent.channels,
        flowNodes: nodes,
        flowEdges: edges,
        updatedAt: serverTimestamp(),
      });
      await recordAuditLog({
        workspaceId,
        ownerId,
        actorEmail,
        action: 'agent.flow_saved',
        target: agentName.trim() || activeAgent.name,
        details: `${nodes.length} nœuds et ${edges.length} connexions sauvegardés`,
      });
      setSaveNotice('Flux enregistré dans Firestore.');
      window.setTimeout(() => setSaveNotice(''), 2500);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    } finally {
      setSaving(false);
    }
  };

  const handleTestAgent = async () => {
    const clean = testInput.trim();
    if (!clean || testing) return;
    setTesting(true);
    setTestReply('');
    setTestTrace([]);
    setTestCitations([]);
    setTestConfidence(null);
    setTestLatency(null);

    try {
      const res = await fetch('/api/ai/chat/stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          workspaceId,
          message: clean,
          channel: 'Studio Flow Test',
          systemPrompt,
          flowNodes: nodes,
          flowEdges: edges,
          ragChunks: chunks.map((c) => ({
            docTitle: docs.find((d) => d.id === c.docId)?.title || c.docTitle || 'Document',
            text: c.text,
            embedding: c.embedding,
          })),
        }),
      });

      if (!res.ok || !res.body) {
        const err = (await res.json().catch(() => ({}))) as { error?: string };
        setTestReply(`Erreur: ${err.error || 'Échec du test.'}`);
        return;
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let streamText = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';
        let currentEvent = '';
        for (const rawLine of lines) {
          const line = rawLine.trim();
          if (line.startsWith('event:')) {
            currentEvent = line.slice(6).trim();
          } else if (line.startsWith('data:')) {
            try {
              const payload = JSON.parse(line.slice(5).trim()) as {
                delta?: string;
                executionTrace?: FlowTraceStep[];
                citations?: RagCitation[];
                confidencePct?: number;
                latencyMs?: number;
                error?: string;
              };
              if (currentEvent === 'meta') {
                if (payload.executionTrace) setTestTrace(payload.executionTrace);
                if (payload.citations) setTestCitations(payload.citations);
                if (typeof payload.confidencePct === 'number') setTestConfidence(payload.confidencePct);
              } else if (currentEvent === 'token' && payload.delta) {
                streamText += payload.delta;
                setTestReply(streamText);
              } else if (currentEvent === 'done') {
                if (typeof payload.latencyMs === 'number') setTestLatency(payload.latencyMs);
              } else if (currentEvent === 'error' && payload.error) {
                setTestReply(`Erreur: ${payload.error}`);
              }
            } catch {
              // Ignore malformed chunk
            }
          }
        }
      }
    } catch {
      setTestReply('Impossible de contacter le serveur IA.');
    } finally {
      setTesting(false);
    }
  };

  if (!activeAgent) {
    return (
      <div className="glass-card rounded-2xl p-8 text-center text-sm text-slate-500">
        Aucun agent disponible dans cet espace.
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Toolbar + Multi-Agent Controls */}
      <div className="glass-card space-y-3 rounded-2xl px-5 py-3.5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2.5">
            <select
              value={activeAgent.id}
              onChange={(e) => setSelectedAgentId(e.target.value)}
              aria-label="Sélectionner un agent"
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900 dark:border-white/15 dark:bg-slate-900 dark:text-white"
            >
              {agents.map((ag) => (
                <option key={ag.id} value={ag.id}>
                  {ag.name}
                </option>
              ))}
            </select>

            {canEdit && (
              <button
                type="button"
                onClick={() => setShowNewAgentForm((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-500/40 bg-cyan-500/10 px-3 py-2 text-xs font-semibold text-cyan-700 hover:bg-cyan-500/20 dark:text-cyan-300"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Nouvel agent</span>
              </button>
            )}

            {canAdmin && agents.length > 1 && (
              <button
                type="button"
                onClick={handleDeleteAgent}
                title="Supprimer cet agent"
                className="inline-flex items-center gap-1 rounded-xl border border-rose-500/30 px-2.5 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-500/10 dark:text-rose-400"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            )}

            <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {nodes.length} nœuds · {edges.length} connexions
            </span>
            {saveNotice && (
              <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                {saveNotice}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            {connectFromId && (
              <button
                type="button"
                onClick={() => setConnectFromId(null)}
                className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs font-semibold text-amber-700 dark:text-amber-300"
              >
                Annuler la liaison (cliquez un nœud cible)
              </button>
            )}
            <button
              type="button"
              disabled={!canEdit || saving}
              onClick={saveFlowToFirestore}
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-cyan-500 px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
            >
              <Save className="h-3.5 w-3.5" />
              <span>{saving ? 'Enregistrement…' : 'Enregistrer le flux'}</span>
            </button>
          </div>
        </div>

        {showNewAgentForm && (
          <div className="flex flex-wrap items-center gap-2 border-t border-slate-200 pt-3 dark:border-white/10">
            <input
              type="text"
              value={newAgentName}
              onChange={(e) => setNewAgentName(e.target.value)}
              placeholder="Nom du nouvel agent (ex: Concierge E-Commerce AR/FR)"
              className="min-w-[220px] flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 dark:border-white/15 dark:bg-slate-950 dark:text-white"
            />
            <input
              type="text"
              value={newAgentDesc}
              onChange={(e) => setNewAgentDesc(e.target.value)}
              placeholder="Rôle court (optionnel)"
              className="min-w-[180px] flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 dark:border-white/15 dark:bg-slate-950 dark:text-white"
            />
            <button
              type="button"
              disabled={creatingAgent || !newAgentName.trim()}
              onClick={handleCreateAgent}
              className="rounded-xl bg-violet-600 px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
            >
              {creatingAgent ? 'Création…' : 'Créer l’agent'}
            </button>
          </div>
        )}
      </div>

      {/* Main 3-column Studio Canvas */}
      <div className="grid gap-5 xl:grid-cols-12">
        {/* Left Node Palette */}
        <div className="glass-card rounded-2xl p-4 xl:col-span-2">
          <p className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Blocs No-Code
          </p>
          <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            Cliquez pour ajouter au graphe puis déplacez librement.
          </p>
          <div className="mt-3 space-y-2">
            {NODE_PALETTE.map((item) => {
              const Icon = getNodeIcon(item.kind);
              return (
                <button
                  key={item.kind}
                  type="button"
                  disabled={!canEdit}
                  onClick={() => addNode(item)}
                  className="flex w-full items-center justify-between rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-left text-xs font-semibold text-slate-800 transition hover:border-cyan-500/60 dark:border-white/10 dark:bg-white/5 dark:text-slate-200"
                >
                  <span className="flex items-center gap-2">
                    <Icon className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-400" />
                    <span>{item.label}</span>
                  </span>
                  <Plus className="h-3.5 w-3.5 text-slate-400" />
                </button>
              );
            })}
          </div>
        </div>

        {/* Center Draggable SVG + Node Canvas */}
        <div
          ref={canvasRef}
          onPointerMove={handleCanvasPointerMove}
          onPointerUp={handleCanvasPointerUp}
          onPointerLeave={handleCanvasPointerUp}
          className="glass-card bg-grid-pattern relative min-h-[460px] overflow-hidden rounded-2xl xl:col-span-7"
        >
          <svg className="pointer-events-none absolute inset-0 h-full w-full">
            <defs>
              <marker
                id="arrow"
                viewBox="0 0 10 10"
                refX="8"
                refY="5"
                markerWidth="6"
                markerHeight="6"
                orient="auto-start-reverse"
              >
                <path d="M 0 1 L 10 5 L 0 9 z" fill="#06b6d4" />
              </marker>
            </defs>
            {edges.map((edge) => {
              const fromNode = nodes.find((n) => n.id === edge.from);
              const toNode = nodes.find((n) => n.id === edge.to);
              if (!fromNode || !toNode) return null;
              const x1 = fromNode.x + 176;
              const y1 = fromNode.y + 38;
              const x2 = toNode.x;
              const y2 = toNode.y + 38;
              const dx = Math.max(40, Math.abs(x2 - x1) * 0.5);
              return (
                <path
                  key={edge.id}
                  d={`M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`}
                  fill="none"
                  stroke="#06b6d4"
                  strokeOpacity="0.65"
                  strokeWidth="2"
                  markerEnd="url(#arrow)"
                />
              );
            })}
          </svg>

          {nodes.map((node) => {
            const Icon = getNodeIcon(node.kind);
            const isSelected = node.id === selectedNodeId;
            const paletteInfo = NODE_PALETTE.find((p) => p.kind === node.kind);
            const traceMatch = testTrace.find((t) => t.nodeId === node.id);
            return (
              <div
                key={node.id}
                onPointerDown={(e) => handleNodePointerDown(e, node)}
                style={{ left: `${node.x}px`, top: `${node.y}px` }}
                className={`absolute w-44 cursor-grab select-none rounded-xl border bg-white/95 p-3 shadow-md transition-shadow active:cursor-grabbing dark:bg-slate-900/95 ${
                  isSelected
                    ? 'border-cyan-500 ring-2 ring-cyan-500/30'
                    : traceMatch?.status === 'executed'
                      ? 'border-emerald-500'
                      : traceMatch?.status === 'handoff'
                        ? 'border-amber-500'
                        : 'border-slate-300 dark:border-white/15'
                }`}
              >
                <div className="flex items-center gap-2">
                  <div
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border ${
                      paletteInfo?.color || ''
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-bold text-slate-900 dark:text-white">
                      {node.label}
                    </p>
                    <p className="truncate text-[10px] text-slate-500 dark:text-slate-400">
                      {node.subtitle}
                    </p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Right Inspector & Real Flow Execution Tester */}
        <div className="glass-card flex flex-col justify-between gap-4 rounded-2xl p-4 xl:col-span-3">
          <div className="space-y-3">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Inspecteur
            </p>

            <div className="grid grid-cols-3 gap-2">
              <div className="col-span-2">
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                  Nom de l’agent
                </label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={agentName}
                  onChange={(e) => setAgentName(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 dark:border-white/15 dark:bg-slate-950 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                  Langue
                </label>
                <select
                  disabled={!canEdit}
                  value={defaultLanguage}
                  onChange={(e) =>
                    setDefaultLanguage(e.target.value as 'auto' | 'fr' | 'ar' | 'en')
                  }
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-2 py-1.5 text-xs text-slate-900 dark:border-white/15 dark:bg-slate-950 dark:text-white"
                >
                  <option value="auto">Auto</option>
                  <option value="fr">FR</option>
                  <option value="ar">AR</option>
                  <option value="en">EN</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                Prompt système (instructions IA)
              </label>
              <textarea
                rows={2}
                disabled={!canEdit}
                value={systemPrompt}
                onChange={(e) => setSystemPrompt(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 dark:border-white/15 dark:bg-slate-950 dark:text-white"
              />
            </div>

            {selectedNode && (
              <div className="space-y-2.5 border-t border-slate-200 pt-3 dark:border-white/10">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-cyan-700 dark:text-cyan-300">
                    Nœud : {selectedNode.label}
                  </span>
                  {canEdit && (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setConnectFromId(selectedNode.id)}
                        title="Relier vers un autre nœud"
                        className="rounded-lg border border-slate-300 p-1.5 text-slate-700 hover:border-cyan-500 dark:border-white/15 dark:text-slate-300"
                      >
                        <Link2 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={deleteSelectedNode}
                        title="Supprimer le nœud"
                        className="rounded-lg border border-rose-500/30 p-1.5 text-rose-600 hover:bg-rose-500/10 dark:text-rose-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}
                </div>

                <input
                  type="text"
                  disabled={!canEdit}
                  value={selectedNode.label}
                  onChange={(e) =>
                    setNodes((prev) =>
                      prev.map((n) => (n.id === selectedNode.id ? { ...n, label: e.target.value } : n))
                    )
                  }
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 dark:border-white/15 dark:bg-slate-950 dark:text-white"
                />

                <textarea
                  rows={2}
                  disabled={!canEdit}
                  value={selectedNode.configText}
                  onChange={(e) =>
                    setNodes((prev) =>
                      prev.map((n) =>
                        n.id === selectedNode.id ? { ...n, configText: e.target.value } : n
                      )
                    )
                  }
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 dark:border-white/15 dark:bg-slate-950 dark:text-white"
                />
              </div>
            )}
          </div>

          {/* Live Workflow Engine Test Box */}
          <div className="border-t border-slate-200 pt-3 dark:border-white/10">
            <div className="flex items-center justify-between text-xs font-bold text-slate-800 dark:text-slate-200">
              <span className="flex items-center gap-1.5">
                <Play className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-400" />
                <span>Exécuter le graphe (SSE)</span>
              </span>
              {testConfidence !== null && (
                <span className="font-mono text-[11px] text-emerald-600 dark:text-emerald-400">
                  {testConfidence}% conf.
                </span>
              )}
            </div>
            <div className="mt-2 flex gap-2">
              <input
                type="text"
                value={testInput}
                onChange={(e) => setTestInput(e.target.value)}
                placeholder="Ex: Délai livraison ou parler à un conseiller"
                className="flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 dark:border-white/15 dark:bg-slate-950 dark:text-white"
              />
              <button
                type="button"
                onClick={handleTestAgent}
                disabled={testing}
                className="rounded-xl bg-violet-600 px-3 py-2 text-white disabled:opacity-50"
              >
                <Send className="h-3.5 w-3.5" />
              </button>
            </div>

            {testReply && (
              <div className="mt-2 space-y-2 rounded-xl border border-slate-200 bg-slate-100/80 p-2.5 text-xs leading-relaxed text-slate-700 dark:border-white/10 dark:bg-black/30 dark:text-slate-300">
                <p>{testReply}</p>
                {testLatency !== null && (
                  <p className="font-mono text-[10px] text-slate-500">{testLatency} ms</p>
                )}
              </div>
            )}

            {testCitations.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1">
                {testCitations.map((c, idx) => (
                  <span
                    key={`${c.docTitle}-${idx}`}
                    className="rounded-md bg-cyan-500/15 px-2 py-0.5 font-mono text-[10px] text-cyan-700 dark:text-cyan-300"
                  >
                    [{idx + 1}] {c.docTitle} ({Math.round(c.score * 100)}%)
                  </span>
                ))}
              </div>
            )}

            {testTrace.length > 0 && (
              <div className="mt-2 max-h-36 space-y-1 overflow-y-auto border-t border-slate-200 pt-2 dark:border-white/10">
                {testTrace.map((step) => (
                  <div
                    key={step.nodeId}
                    className="flex items-start gap-1.5 text-[10px] text-slate-600 dark:text-slate-300"
                  >
                    <CheckCircle2
                      className={`mt-0.5 h-3 w-3 shrink-0 ${
                        step.status === 'executed'
                          ? 'text-emerald-500'
                          : step.status === 'handoff'
                            ? 'text-amber-500'
                            : 'text-slate-400'
                      }`}
                    />
                    <span className="leading-tight">
                      <strong>{step.label}</strong>: {step.detail}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
