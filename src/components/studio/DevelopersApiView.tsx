import { useState, type FormEvent } from 'react';
import { Check, Copy, KeyRound, Play, Plus, Terminal, Trash2 } from 'lucide-react';
import { deleteDoc, doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import { recordAuditLog } from '../../lib/audit';
import type { Agent, ApiKeyMeta, WorkspaceRole } from '../../types/saas';

interface DevelopersApiViewProps {
  workspaceId: string;
  ownerId: string;
  actorEmail: string;
  agents: Agent[];
  apiKeys: ApiKeyMeta[];
  role: WorkspaceRole;
}

export default function DevelopersApiView({
  workspaceId,
  ownerId,
  actorEmail,
  agents,
  apiKeys,
  role,
}: DevelopersApiViewProps) {
  const canAdmin = role === 'owner' || role === 'admin';
  const [keyLabel, setKeyLabel] = useState('Backend Production');
  const [creating, setCreating] = useState(false);
  const [revealedKey, setRevealedKey] = useState('');
  const [copied, setCopied] = useState(false);

  // Live REST /api/v1/agents/chat tester
  const [bearerInput, setBearerInput] = useState('');
  const [testChannel, setTestChannel] = useState('whatsapp');
  const [testMessage, setTestMessage] = useState('Où est ma commande #4821 ?');
  const [runningApi, setRunningApi] = useState(false);
  const [apiResponseJson, setApiResponseJson] = useState('');
  const [rateLimitInfo, setRateLimitInfo] = useState<{
    limit: string;
    remaining: string;
    reset: string;
    status: number;
  } | null>(null);

  const handleGenerateKey = async (e: FormEvent) => {
    e.preventDefault();
    if (!canAdmin || creating) return;
    setCreating(true);
    try {
      const res = await fetch('/api/keys/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          label: keyLabel.trim() || 'Production Key',
          workspaceId,
        }),
      });
      const data = (await res.json()) as {
        apiKey: string;
        keyHash: string;
        prefix: string;
        label: string;
      };
      if (!res.ok || !data.apiKey) return;

      const keyId = `key_${Date.now().toString(36)}`;
      const path = `workspaces/${workspaceId}/apiKeys/${keyId}`;
      try {
        await setDoc(doc(db, 'workspaces', workspaceId, 'apiKeys', keyId), {
          ownerId,
          name: data.label.slice(0, 100),
          prefix: data.prefix.slice(0, 24),
          keyHash: data.keyHash,
          createdAt: serverTimestamp(),
        });
        void recordAuditLog({
          workspaceId,
          ownerId,
          actorEmail,
          action: 'apikey.created',
          target: data.label,
          details: `Clé créée (${data.prefix})`,
        });
      } catch (fsErr) {
        handleFirestoreError(fsErr, OperationType.CREATE, path);
      }

      setRevealedKey(data.apiKey);
      setBearerInput(data.apiKey);
    } finally {
      setCreating(false);
    }
  };

  const handleRevokeKey = async (k: ApiKeyMeta) => {
    if (!canAdmin) return;
    const path = `workspaces/${workspaceId}/apiKeys/${k.id}`;
    try {
      await fetch('/api/keys/revoke', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ keyHash: k.keyHash }),
      });
      await deleteDoc(doc(db, 'workspaces', workspaceId, 'apiKeys', k.id));
      void recordAuditLog({
        workspaceId,
        ownerId,
        actorEmail,
        action: 'apikey.revoked',
        target: k.name,
        details: `Clé révoquée (${k.prefix})`,
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, path);
    }
  };

  const handleCopyKey = async () => {
    if (!revealedKey) return;
    await navigator.clipboard.writeText(revealedKey);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  const handleRunRestEndpoint = async (e: FormEvent) => {
    e.preventDefault();
    if (!bearerInput.trim() || !testMessage.trim() || runningApi) return;
    setRunningApi(true);
    setApiResponseJson('');
    setRateLimitInfo(null);
    try {
      const res = await fetch('/api/v1/agents/chat', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${bearerInput.trim()}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          agentId: agents[0]?.id || 'agt_support_fr_ar',
          channel: testChannel,
          locale: 'auto',
          message: testMessage.trim(),
        }),
      });
      const limit = res.headers.get('X-RateLimit-Limit');
      const remaining = res.headers.get('X-RateLimit-Remaining');
      const reset = res.headers.get('X-RateLimit-Reset');
      if (limit || remaining || reset) {
        setRateLimitInfo({
          limit: limit || '60',
          remaining: remaining || '—',
          reset: reset ? `${reset}s` : '60s',
          status: res.status,
        });
      }
      const json = await res.json();
      setApiResponseJson(JSON.stringify(json, null, 2));
    } catch {
      setApiResponseJson(JSON.stringify({ error: 'Erreur de connexion à /api/v1/agents/chat' }, null, 2));
    } finally {
      setRunningApi(false);
    }
  };

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      {/* Left: API Key Management */}
      <div className="space-y-6 lg:col-span-6">
        <div className="glass-card rounded-2xl p-6">
          <div className="flex items-center gap-2">
            <KeyRound className="h-5 w-5 text-cyan-600 dark:text-cyan-400" />
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Clés API &amp; Hachage SHA-256
            </h3>
          </div>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Seul le condensat SHA-256 et le préfixe sont stockés en base. Conservez votre clé secrète lors de sa création.
          </p>

          <form onSubmit={handleGenerateKey} className="mt-4 flex gap-2">
            <input
              type="text"
              disabled={!canAdmin}
              value={keyLabel}
              onChange={(e) => setKeyLabel(e.target.value)}
              placeholder="Nom de la clé (ex: Backend Production)"
              className="flex-1 rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-xs text-slate-900 dark:border-white/15 dark:bg-slate-950 dark:text-white"
            />
            <button
              type="submit"
              disabled={!canAdmin || creating}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-violet-600 to-cyan-500 px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Générer</span>
            </button>
          </form>

          {revealedKey && (
            <div className="mt-4 rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-4">
              <p className="text-xs font-bold text-emerald-700 dark:text-emerald-300">
                Clé secrète générée (copiez-la maintenant, elle ne sera plus réaffichée) :
              </p>
              <div className="mt-2 flex items-center justify-between gap-2">
                <code className="break-all font-mono text-xs text-slate-900 dark:text-white">
                  {revealedKey}
                </code>
                <button
                  type="button"
                  onClick={handleCopyKey}
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white"
                >
                  {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  <span>{copied ? 'Copié' : 'Copier'}</span>
                </button>
              </div>
            </div>
          )}

          <div className="mt-5 space-y-2.5">
            {apiKeys.length === 0 ? (
              <p className="text-xs text-slate-500">
                Aucune clé créée. Générez une clé pour tester l’endpoint <span className="font-mono">/api/v1/agents/chat</span>.
              </p>
            ) : (
              apiKeys.map((k) => (
                <div
                  key={k.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white/80 px-4 py-3 dark:border-white/10 dark:bg-white/[0.03]"
                >
                  <div>
                    <p className="text-xs font-bold text-slate-900 dark:text-white">{k.name}</p>
                    <p className="font-mono text-[11px] text-slate-500">{k.prefix}</p>
                  </div>
                  {canAdmin && (
                    <button
                      type="button"
                      onClick={() => handleRevokeKey(k)}
                      aria-label="Révoquer la clé"
                      className="rounded-lg p-2 text-slate-400 hover:bg-rose-500/10 hover:text-rose-500"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Right: Live REST API Sandbox */}
      <div className="glass-card rounded-2xl p-6 lg:col-span-6">
        <div className="flex items-center gap-2">
          <Terminal className="h-5 w-5 text-violet-600 dark:text-violet-400" />
          <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
            Tester l’API REST (/api/v1/agents/chat)
          </h3>
        </div>

        <form onSubmit={handleRunRestEndpoint} className="mt-4 space-y-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Authorization: Bearer &lt;votre_clé&gt;
            </label>
            <input
              type="text"
              required
              value={bearerInput}
              onChange={(e) => setBearerInput(e.target.value)}
              placeholder="syn_live_..."
              className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 font-mono text-xs text-slate-900 dark:border-white/15 dark:bg-slate-950 dark:text-white"
            />
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Canal
              </label>
              <select
                value={testChannel}
                onChange={(e) => setTestChannel(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 dark:border-white/15 dark:bg-slate-950 dark:text-white"
              >
                <option value="whatsapp">whatsapp</option>
                <option value="slack">slack</option>
                <option value="web">web</option>
                <option value="telegram">telegram</option>
              </select>
            </div>
            <div className="col-span-2">
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Message client
              </label>
              <input
                type="text"
                required
                value={testMessage}
                onChange={(e) => setTestMessage(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 dark:border-white/15 dark:bg-slate-950 dark:text-white"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={runningApi}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-violet-600 py-2.5 text-xs font-semibold text-white"
          >
            <Play className="h-3.5 w-3.5" />
            <span>{runningApi ? 'Exécution POST /api/v1/agents/chat…' : 'Exécuter la requête REST'}</span>
          </button>
        </form>

        {rateLimitInfo && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-cyan-500/30 bg-cyan-500/10 px-3.5 py-2 font-mono text-[11px] text-cyan-800 dark:text-cyan-300">
            <span>HTTP {rateLimitInfo.status}</span>
            <span>X-RateLimit-Limit: {rateLimitInfo.limit}/min</span>
            <span>Remaining: {rateLimitInfo.remaining}</span>
            <span>Reset: {rateLimitInfo.reset}</span>
          </div>
        )}

        <pre className="mt-4 max-h-64 overflow-auto rounded-xl bg-slate-950 p-4 font-mono text-xs text-emerald-300">
          {apiResponseJson ||
            '// Générez une clé à gauche puis exécutez POST /api/v1/agents/chat pour inspecter la réponse réelle.'}
        </pre>
      </div>
    </div>
  );
}
