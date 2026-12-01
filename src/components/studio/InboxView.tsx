import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  BookOpen,
  Bot,
  CheckCircle2,
  Loader2,
  MessageSquarePlus,
  Mic,
  MicOff,
  Send,
  Sparkles,
  UserCheck,
  Volume2,
} from 'lucide-react';
import {
  collection,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import { recordAuditLog } from '../../lib/audit';
import type {
  Agent,
  ChannelKey,
  Conversation,
  ConversationMessage,
  ConversationStatus,
  KnowledgeChunk,
  KnowledgeDoc,
  RagCitation,
  WorkspaceRole,
} from '../../types/saas';

interface InboxViewProps {
  workspaceId: string;
  ownerId: string;
  actorEmail: string;
  agents: Agent[];
  conversations: Conversation[];
  docs: KnowledgeDoc[];
  chunks: KnowledgeChunk[];
  role: WorkspaceRole;
}

export default function InboxView({
  workspaceId,
  ownerId,
  actorEmail,
  agents,
  conversations,
  docs,
  chunks,
  role,
}: InboxViewProps) {
  const canEdit = role === 'owner' || role === 'admin' || role === 'editor';
  const [channelFilter, setChannelFilter] = useState<'all' | ChannelKey>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | ConversationStatus>('all');
  const [selectedConvId, setSelectedConvId] = useState(conversations[0]?.id || '');
  const [messages, setMessages] = useState<ConversationMessage[]>([]);
  const [replyText, setReplyText] = useState('');
  const [sending, setSending] = useState(false);
  const [aiError, setAiError] = useState('');

  // Live SSE streaming + RAG citations & confidence state
  const [streamingText, setStreamingText] = useState('');
  const [lastAiMeta, setLastAiMeta] = useState<{
    convId: string;
    confidencePct?: number;
    citations?: RagCitation[];
    handoffTriggered?: boolean;
  } | null>(null);
  const [expandedCiteIdx, setExpandedCiteIdx] = useState<number | null>(null);

  // Voice STT / TTS
  const [recording, setRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [speakingMsgId, setSpeakingMsgId] = useState<string | null>(null);
  const mediaRecRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);

  const filtered = conversations.filter((c) => {
    if (channelFilter !== 'all' && c.channel !== channelFilter) return false;
    if (statusFilter !== 'all' && c.status !== statusFilter) return false;
    return true;
  });

  const activeConv =
    filtered.find((c) => c.id === selectedConvId) ||
    conversations.find((c) => c.id === selectedConvId) ||
    filtered[0] ||
    null;

  useEffect(() => {
    if (!activeConv) {
      setMessages([]);
      return;
    }
    const path = `workspaces/${workspaceId}/conversations/${activeConv.id}/messages`;
    const q = query(
      collection(db, 'workspaces', workspaceId, 'conversations', activeConv.id, 'messages'),
      where('ownerId', '==', ownerId)
    );

    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<ConversationMessage, 'id'>),
        }));
        list.sort((a, b) => {
          const ta = (a.createdAt as { toMillis?: () => number } | undefined)?.toMillis?.() ?? 0;
          const tb = (b.createdAt as { toMillis?: () => number } | undefined)?.toMillis?.() ?? 0;
          return ta - tb;
        });
        setMessages(list);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, path);
      }
    );

    return () => unsub();
  }, [workspaceId, ownerId, activeConv?.id]);

  const sendMessageToThread = async (
    sender: 'agent' | 'bot',
    text: string,
    latencyMs = 0,
    forcedStatus?: ConversationStatus
  ) => {
    if (!activeConv || !canEdit || !text.trim()) return;
    const msgId = `msg_${Date.now().toString(36)}`;
    const ts = serverTimestamp();
    const batch = writeBatch(db);
    const convRef = doc(db, 'workspaces', workspaceId, 'conversations', activeConv.id);
    const msgRef = doc(
      db,
      'workspaces',
      workspaceId,
      'conversations',
      activeConv.id,
      'messages',
      msgId
    );

    const lang = /[\u0600-\u06FF]/.test(text) ? 'AR' : 'FR';
    batch.set(msgRef, {
      ownerId,
      sender,
      text: text.trim().slice(0, 4000),
      language: lang,
      latencyMs,
      createdAt: ts,
    });

    const nextStatus =
      forcedStatus ||
      (activeConv.status === 'resolved' ? 'human_handoff' : activeConv.status);

    batch.update(convRef, {
      lastMessage: text.trim().slice(0, 500),
      messageCount: (activeConv.messageCount || 0) + 1,
      status: nextStatus,
      csatScore: activeConv.csatScore || 5,
      updatedAt: ts,
    });

    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.WRITE,
        `workspaces/${workspaceId}/conversations/${activeConv.id}`
      );
    }
  };

  const handleHumanReply = async (e: FormEvent) => {
    e.preventDefault();
    if (!replyText.trim() || sending) return;
    setSending(true);
    try {
      await sendMessageToThread('agent', replyText);
      setReplyText('');
    } finally {
      setSending(false);
    }
  };

  const handleAiAssistReply = async () => {
    if (!activeConv || sending) return;
    setSending(true);
    setAiError('');
    setStreamingText('');
    setExpandedCiteIdx(null);
    try {
      const lastUserText =
        [...messages].reverse().find((m) => m.sender === 'user')?.text || activeConv.lastMessage;

      // Query RAG if chunks exist
      let matchedChunks: Array<{ docTitle?: string; text: string; score?: number }> = [];
      if (chunks.length > 0) {
        const ragRes = await fetch('/api/rag/query', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            query: lastUserText,
            topK: 3,
            chunks: chunks.map((c) => ({
              id: c.id,
              docId: c.docId,
              docTitle: docs.find((d) => d.id === c.docId)?.title || 'Document',
              text: c.text,
              embedding: c.embedding,
            })),
          }),
        });
        if (ragRes.ok) {
          const ragData = (await ragRes.json()) as {
            matches?: Array<{ docTitle?: string; text: string; score?: number }>;
          };
          matchedChunks = ragData.matches || [];
        }
      }

      const agent = agents.find((a) => a.id === activeConv.agentId) || agents[0];
      const streamRes = await fetch('/api/ai/chat/stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          workspaceId,
          message: lastUserText,
          channel: activeConv.channel,
          systemPrompt: agent?.systemPrompt,
          ragChunks: matchedChunks,
          flowNodes: agent?.flowNodes,
          flowEdges: agent?.flowEdges,
          history: messages.slice(-6).map((m) => ({
            role: m.sender === 'user' ? 'user' : 'model',
            text: m.text,
          })),
        }),
      });

      if (!streamRes.ok || !streamRes.body) {
        const errJson = (await streamRes.json().catch(() => ({}))) as { error?: string };
        setAiError(errJson.error || 'Échec de génération IA.');
        return;
      }

      const reader = streamRes.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let currentEvent = '';
      let accText = '';
      let latencyMs = 180;
      let confidencePct: number | undefined;
      let citations: RagCitation[] = [];
      let handoffTriggered = false;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const rawLine of lines) {
          const line = rawLine.trim();
          if (line.startsWith('event:')) {
            currentEvent = line.slice(6).trim();
          } else if (line.startsWith('data:')) {
            try {
              const payload = JSON.parse(line.slice(5).trim()) as {
                delta?: string;
                latencyMs?: number;
                confidencePct?: number;
                citations?: RagCitation[];
                handoffTriggered?: boolean;
                error?: string;
              };
              if (currentEvent === 'meta') {
                if (typeof payload.confidencePct === 'number') confidencePct = payload.confidencePct;
                if (Array.isArray(payload.citations)) citations = payload.citations;
                if (typeof payload.handoffTriggered === 'boolean') {
                  handoffTriggered = payload.handoffTriggered;
                }
                setLastAiMeta({
                  convId: activeConv.id,
                  confidencePct,
                  citations,
                  handoffTriggered,
                });
              } else if (currentEvent === 'token' && payload.delta) {
                accText += payload.delta;
                setStreamingText(accText);
              } else if (currentEvent === 'done') {
                if (typeof payload.latencyMs === 'number') latencyMs = payload.latencyMs;
                if (typeof payload.confidencePct === 'number') confidencePct = payload.confidencePct;
                if (Array.isArray(payload.citations)) citations = payload.citations;
                if (typeof payload.handoffTriggered === 'boolean') {
                  handoffTriggered = payload.handoffTriggered;
                }
              } else if (currentEvent === 'error' && payload.error) {
                setAiError(payload.error);
              }
            } catch {
              // Ignore partial chunk JSON
            }
          }
        }
      }

      if (accText.trim()) {
        setLastAiMeta({
          convId: activeConv.id,
          confidencePct,
          citations,
          handoffTriggered,
        });
        await sendMessageToThread(
          'bot',
          accText.trim(),
          latencyMs,
          handoffTriggered ? 'human_handoff' : undefined
        );
        if (handoffTriggered) {
          void recordAuditLog({
            workspaceId,
            ownerId,
            actorEmail,
            action: 'inbox.auto_handoff',
            target: activeConv.visitorName,
            details: `Escalade automatique déclenchée (confiance ${confidencePct ?? 0} %) sur ${activeConv.channel}`,
          });
        }
      }
    } catch {
      setAiError('Erreur réseau avec le moteur IA.');
    } finally {
      setStreamingText('');
      setSending(false);
    }
  };

  const handleToggleMic = async () => {
    if (!canEdit) return;
    if (recording && mediaRecRef.current) {
      mediaRecRef.current.stop();
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setAiError('Microphone non disponible sur ce navigateur.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      audioChunksRef.current = [];
      const recorder = new MediaRecorder(stream);
      mediaRecRef.current = recorder;
      setRecording(true);
      setAiError('');

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        setRecording(false);
        stream.getTracks().forEach((tr) => tr.stop());
        const blob = new Blob(audioChunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        const reader = new FileReader();
        reader.onload = async () => {
          const dataUrl = typeof reader.result === 'string' ? reader.result : '';
          const audioBase64 = dataUrl.includes(',') ? dataUrl.split(',')[1] || '' : dataUrl;
          setTranscribing(true);
          try {
            const res = await fetch('/api/audio/transcribe', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ audioBase64, mimeType: blob.type || 'audio/webm' }),
            });
            const data = (await res.json()) as { text?: string; error?: string };
            if (res.ok && data.text) {
              setReplyText((prev) => (prev ? `${prev} ${data.text}` : data.text || ''));
            } else {
              setAiError(data.error || 'Transcription vocale impossible.');
            }
          } catch {
            setAiError('Erreur réseau lors de la transcription.');
          } finally {
            setTranscribing(false);
          }
        };
        reader.readAsDataURL(blob);
      };
      recorder.start();
    } catch {
      setRecording(false);
      setAiError('Autorisation microphone refusée.');
    }
  };

  const handlePlayTts = async (msg: ConversationMessage) => {
    if (!msg.text || speakingMsgId === msg.id) return;
    setSpeakingMsgId(msg.id);
    setAiError('');
    try {
      const res = await fetch('/api/audio/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: msg.text }),
      });
      const data = (await res.json()) as { audioBase64?: string; error?: string };
      if (!res.ok || !data.audioBase64) {
        setAiError(data.error || 'Synthèse vocale indisponible.');
        setSpeakingMsgId(null);
        return;
      }
      const audio = new Audio(`data:audio/wav;base64,${data.audioBase64}`);
      audio.onended = () => setSpeakingMsgId(null);
      audio.onerror = () => setSpeakingMsgId(null);
      await audio.play();
    } catch {
      setAiError('Impossible de lire la piste audio.');
      setSpeakingMsgId(null);
    }
  };

  const updateStatus = async (status: ConversationStatus) => {
    if (!activeConv || !canEdit) return;
    const path = `workspaces/${workspaceId}/conversations/${activeConv.id}`;
    const batch = writeBatch(db);
    batch.update(doc(db, 'workspaces', workspaceId, 'conversations', activeConv.id), {
      status,
      lastMessage: activeConv.lastMessage,
      messageCount: activeConv.messageCount,
      csatScore: activeConv.csatScore,
      updatedAt: serverTimestamp(),
    });
    try {
      await batch.commit();
      void recordAuditLog({
        workspaceId,
        ownerId,
        actorEmail,
        action: status === 'human_handoff' ? 'inbox.handoff' : 'inbox.resolved',
        target: activeConv.visitorName,
        details: `Statut passé à ${status} sur ${activeConv.channel}`,
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  };

  const handleSimulateNewInbound = async () => {
    if (!canEdit) return;
    const convId = `conv_${Date.now().toString(36)}`;
    const ts = serverTimestamp();
    const sampleText = 'Bonjour, pouvez-vous confirmer le délai de livraison vers Lyon ?';
    const batch = writeBatch(db);
    batch.set(doc(db, 'workspaces', workspaceId, 'conversations', convId), {
      ownerId,
      agentId: agents[0]?.id || 'agt_support_fr_ar',
      channel: 'slack',
      visitorName: 'Nadia Cherif',
      status: 'bot_active',
      lastMessage: sampleText,
      messageCount: 1,
      csatScore: 5,
      createdAt: ts,
      updatedAt: ts,
    });
    batch.set(doc(db, 'workspaces', workspaceId, 'conversations', convId, 'messages', 'msg_0'), {
      ownerId,
      sender: 'user',
      text: sampleText,
      language: 'FR',
      latencyMs: 0,
      createdAt: ts,
    });
    try {
      await batch.commit();
      setSelectedConvId(convId);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `workspaces/${workspaceId}/conversations/${convId}`);
    }
  };

  const activeMeta =
    activeConv && lastAiMeta?.convId === activeConv.id ? lastAiMeta : null;

  return (
    <div className="grid gap-5 lg:grid-cols-12">
      {/* Left Thread List */}
      <div className="glass-card flex flex-col rounded-2xl p-4 lg:col-span-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
            Conversations ({filtered.length})
          </h3>
          {canEdit && (
            <button
              type="button"
              onClick={handleSimulateNewInbound}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:border-cyan-500 dark:border-white/15 dark:bg-white/5 dark:text-slate-200"
            >
              <MessageSquarePlus className="h-3.5 w-3.5" />
              <span>Simuler client</span>
            </button>
          )}
        </div>

        <div className="mt-3 grid grid-cols-2 gap-2">
          <select
            value={channelFilter}
            onChange={(e) => setChannelFilter(e.target.value as 'all' | ChannelKey)}
            aria-label="Filtrer par canal"
            className="rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-800 dark:border-white/15 dark:bg-slate-900 dark:text-slate-200"
          >
            <option value="all">Tous les canaux</option>
            <option value="web">Web</option>
            <option value="whatsapp">WhatsApp</option>
            <option value="slack">Slack</option>
            <option value="messenger">Messenger</option>
            <option value="telegram">Telegram</option>
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | ConversationStatus)}
            aria-label="Filtrer par statut"
            className="rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-800 dark:border-white/15 dark:bg-slate-900 dark:text-slate-200"
          >
            <option value="all">Tous les statuts</option>
            <option value="bot_active">Bot actif</option>
            <option value="human_handoff">Escalade humaine</option>
            <option value="resolved">Résolu</option>
          </select>
        </div>

        <div className="mt-3 space-y-2 overflow-y-auto">
          {filtered.map((conv) => {
            const active = conv.id === activeConv?.id;
            return (
              <button
                key={conv.id}
                type="button"
                onClick={() => setSelectedConvId(conv.id)}
                className={`w-full rounded-xl border p-3 text-left transition ${
                  active
                    ? 'border-cyan-500 bg-cyan-500/10'
                    : 'border-slate-200 bg-white/70 hover:border-slate-300 dark:border-white/10 dark:bg-white/[0.02]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-900 dark:text-white">
                    {conv.visitorName}
                  </span>
                  <span className="rounded-md bg-slate-200 px-1.5 py-0.5 font-mono text-[10px] uppercase text-slate-700 dark:bg-white/10 dark:text-slate-300">
                    {conv.channel}
                  </span>
                </div>
                <p className="mt-1 truncate text-xs text-slate-500 dark:text-slate-400">
                  {conv.lastMessage}
                </p>
                <p className="mt-1.5 text-[10px] font-semibold text-cyan-700 dark:text-cyan-300">
                  {conv.status === 'human_handoff'
                    ? 'Transfert humain requis'
                    : conv.status === 'resolved'
                      ? 'Résolu'
                      : 'Automatisé par IA'}
                </p>
              </button>
            );
          })}
        </div>
      </div>

      {/* Right Thread Messages & Handoff Controls */}
      <div className="glass-card flex min-h-[480px] flex-col justify-between rounded-2xl lg:col-span-8">
        {activeConv ? (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5 dark:border-white/10">
              <div>
                <p className="font-display text-sm font-bold text-slate-900 dark:text-white">
                  {activeConv.visitorName} · <span className="uppercase">{activeConv.channel}</span>
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Statut actuel : {activeConv.status}
                </p>
              </div>

              {canEdit && (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={sending}
                    onClick={handleAiAssistReply}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-violet-600 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>{streamingText ? 'Streaming IA…' : 'Répondre via IA + RAG'}</span>
                  </button>
                  {activeConv.status !== 'human_handoff' && activeConv.status !== 'resolved' && (
                    <button
                      type="button"
                      onClick={() => updateStatus('human_handoff')}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-1.5 text-xs font-semibold text-amber-700 dark:text-amber-300"
                    >
                      <UserCheck className="h-3.5 w-3.5" />
                      <span>Prendre la main</span>
                    </button>
                  )}
                  {activeConv.status !== 'resolved' && (
                    <button
                      type="button"
                      onClick={() => updateStatus('resolved')}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3 py-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>Clôturer</span>
                    </button>
                  )}
                </div>
              )}
            </div>

            <div className="flex-1 space-y-3 overflow-y-auto p-5">
              {messages.map((m) => {
                const isRtl = /[\u0600-\u06FF]/.test(m.text);
                const isInbound = m.sender === 'user';
                return (
                  <div
                    key={m.id}
                    className={`flex items-start gap-2.5 ${isInbound ? 'justify-start' : 'justify-end'}`}
                  >
                    {isInbound && (
                      <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-slate-200 text-slate-700 dark:bg-white/10 dark:text-slate-300">
                        <UserCheck className="h-3.5 w-3.5" />
                      </div>
                    )}
                    <div
                      dir={isRtl ? 'rtl' : 'ltr'}
                      className={`max-w-[78%] rounded-2xl px-4 py-2.5 text-xs leading-relaxed ${
                        isInbound
                          ? 'border border-slate-200 bg-white text-slate-800 dark:border-white/10 dark:bg-slate-900 dark:text-slate-200'
                          : m.sender === 'agent'
                            ? 'bg-emerald-600 text-white'
                            : 'bg-gradient-to-r from-violet-600 to-blue-600 text-white'
                      }`}
                    >
                      <p>{m.text}</p>
                      <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 font-mono text-[10px] opacity-80">
                        <span>
                          {m.sender === 'user' ? 'Client' : m.sender === 'agent' ? 'Conseiller' : 'Bot IA'} ·{' '}
                          {m.language}
                          {m.latencyMs > 0 ? ` · ${m.latencyMs} ms` : ''}
                        </span>
                        {!isInbound && (
                          <button
                            type="button"
                            onClick={() => handlePlayTts(m)}
                            disabled={speakingMsgId === m.id}
                            className="inline-flex items-center gap-1 rounded bg-white/15 px-1.5 py-0.5 text-[10px] font-semibold text-white hover:bg-white/25 disabled:opacity-60"
                          >
                            <Volume2 className="h-3 w-3" />
                            <span>{speakingMsgId === m.id ? 'Lecture…' : 'Écouter'}</span>
                          </button>
                        )}
                      </div>
                    </div>
                    {!isInbound && (
                      <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-cyan-500/20 text-cyan-700 dark:text-cyan-300">
                        <Bot className="h-3.5 w-3.5" />
                      </div>
                    )}
                  </div>
                );
              })}

              {streamingText && (
                <div className="flex items-start justify-end gap-2.5">
                  <div className="max-w-[78%] rounded-2xl bg-gradient-to-r from-violet-600 to-blue-600 px-4 py-2.5 text-xs leading-relaxed text-white">
                    <p>{streamingText}</p>
                    <p className="mt-1 font-mono text-[10px] opacity-80">
                      Streaming temps réel (SSE)…
                    </p>
                  </div>
                  <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-cyan-500/20 text-cyan-700 dark:text-cyan-300">
                    <Bot className="h-3.5 w-3.5" />
                  </div>
                </div>
              )}

              {activeMeta && (
                <div className="rounded-xl border border-cyan-500/25 bg-cyan-500/5 p-3 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-cyan-700 dark:text-cyan-300">
                      Analyse IA : Confiance {activeMeta.confidencePct ?? 88} %
                      {activeMeta.handoffTriggered ? ' · Escalade humaine déclenchée' : ''}
                    </span>
                    {activeMeta.citations && activeMeta.citations.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {activeMeta.citations.map((cite, idx) => (
                          <button
                            key={`${cite.docTitle}-${idx}`}
                            type="button"
                            onClick={() => setExpandedCiteIdx(expandedCiteIdx === idx ? null : idx)}
                            className="inline-flex items-center gap-1 rounded-md border border-cyan-500/30 bg-white px-2 py-0.5 text-[10px] font-semibold text-cyan-700 dark:bg-slate-900 dark:text-cyan-300"
                          >
                            <BookOpen className="h-3 w-3" />
                            <span>
                              {cite.docTitle} ({Math.round(cite.score * 100)} %)
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                  {expandedCiteIdx !== null && activeMeta.citations?.[expandedCiteIdx] && (
                    <p className="mt-2 rounded-lg border border-cyan-500/20 bg-white/80 p-2.5 text-[11px] leading-relaxed text-slate-700 dark:bg-slate-950/70 dark:text-slate-300">
                      {activeMeta.citations[expandedCiteIdx].text}
                    </p>
                  )}
                </div>
              )}
            </div>

            {aiError && <p className="px-5 pb-2 text-xs text-rose-500">{aiError}</p>}

            <form
              onSubmit={handleHumanReply}
              className="flex items-center gap-2 border-t border-slate-200 px-4 py-3 dark:border-white/10"
            >
              <button
                type="button"
                disabled={!canEdit || transcribing}
                onClick={handleToggleMic}
                aria-label="Dictée vocale"
                title={recording ? 'Arrêter la dictée' : 'Dicter un message'}
                className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border transition ${
                  recording
                    ? 'border-rose-500 bg-rose-500/15 text-rose-600 dark:text-rose-400'
                    : 'border-slate-300 bg-white text-slate-600 hover:border-cyan-500 dark:border-white/15 dark:bg-white/5 dark:text-slate-300'
                }`}
              >
                {transcribing ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : recording ? (
                  <MicOff className="h-3.5 w-3.5" />
                ) : (
                  <Mic className="h-3.5 w-3.5" />
                )}
              </button>
              <input
                type="text"
                disabled={!canEdit}
                value={replyText}
                onChange={(e) => setReplyText(e.target.value)}
                placeholder={
                  recording
                    ? 'Enregistrement vocal en cours…'
                    : 'Répondre en tant que conseiller humain…'
                }
                className="flex-1 bg-transparent px-2 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none dark:text-white"
              />
              <button
                type="submit"
                disabled={!canEdit || sending}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-violet-600 to-cyan-500 px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
              >
                <Send className="h-3.5 w-3.5" />
                <span>Envoyer</span>
              </button>
            </form>
          </>
        ) : (
          <div className="flex h-full items-center justify-center p-8 text-xs text-slate-500">
            Sélectionnez une conversation pour l’afficher.
          </div>
        )}
      </div>
    </div>
  );
}

