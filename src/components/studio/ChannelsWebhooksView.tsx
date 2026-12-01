import { useState } from 'react';
import {
  Check,
  CheckCircle2,
  Code2,
  Copy,
  MessageSquarePlus,
  Radio,
  Save,
  ShieldCheck,
  Sparkles,
  Webhook,
} from 'lucide-react';
import { doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { recordAuditLog } from '../../lib/audit';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import type { Agent, ChannelConfig, WorkspaceRole } from '../../types/saas';

interface ChannelsWebhooksViewProps {
  workspaceId: string;
  ownerId: string;
  actorEmail: string;
  agents: Agent[];
  channels: ChannelConfig[];
  role: WorkspaceRole;
}

const CHANNEL_LABELS: Record<string, { title: string; subtitle: string }> = {
  web: {
    title: 'Web Widget & SDK',
    subtitle: 'Bulle flottante sur votre site avec détection automatique FR/AR/EN.',
  },
  whatsapp: {
    title: 'WhatsApp Business Cloud',
    subtitle: 'Réception et envoi de messages vérifiés via Meta Cloud API.',
  },
  slack: {
    title: 'Slack App & Events',
    subtitle: 'Assistant interne ou escalade d’équipe sur vos canaux Slack.',
  },
  messenger: {
    title: 'Facebook Messenger',
    subtitle: 'Automatisation des messages privés de votre page Meta.',
  },
  telegram: {
    title: 'Telegram Bot API',
    subtitle: 'Connecteur webhook instantané via BotFather.',
  },
};

export default function ChannelsWebhooksView({
  workspaceId,
  ownerId,
  actorEmail,
  agents,
  channels,
  role,
}: ChannelsWebhooksViewProps) {
  const canAdmin = role === 'owner' || role === 'admin';
  const [editingUrls, setEditingUrls] = useState<Record<string, string>>({});
  const [signingSecret, setSigningSecret] = useState('syn_whsec_demo_2026');
  const [testingChannel, setTestingChannel] = useState('');
  const [testOutput, setTestOutput] = useState<{
    channel: string;
    signature: string;
    verified: boolean;
    payload: unknown;
    remoteStatus: { delivered: boolean; detail: string };
  } | null>(null);
  const [testError, setTestError] = useState('');

  // 1-Line Embeddable Widget Studio Configurator
  const [widgetAgentId, setWidgetAgentId] = useState(agents[0]?.id || 'agt_support_fr_ar');
  const [widgetTitle, setWidgetTitle] = useState('SynapseFlow Copilot');
  const [widgetColor, setWidgetColor] = useState('#7c3aed');
  const [widgetLogo, setWidgetLogo] = useState('');
  const [widgetWelcome, setWidgetWelcome] = useState(
    'Bonjour ! Comment puis-je vous aider aujourd’hui ?'
  );
  const [widgetLocale, setWidgetLocale] = useState<'auto' | 'fr' | 'ar' | 'en'>('auto');
  const [savingWidget, setSavingWidget] = useState(false);
  const [widgetNotice, setWidgetNotice] = useState('');
  const [copiedSnippet, setCopiedSnippet] = useState(false);
  const [widgetPreviewLoaded, setWidgetPreviewLoaded] = useState(false);

  // Inbound Webhook Simulator state
  const [simulatingInbound, setSimulatingInbound] = useState<string>('');
  const [inboundResult, setInboundResult] = useState<string>('');

  const origin =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'https://votre-domaine.com';

  const embedSnippet = `<script src="${origin}/embed.js" data-agent="${widgetAgentId}" data-workspace="${workspaceId}" data-color="${widgetColor}" data-title="${widgetTitle.replace(/"/g, '')}" data-lang="${widgetLocale}"${
    widgetLogo.trim() ? ` data-logo="${widgetLogo.trim().replace(/"/g, '')}"` : ''
  } defer></script>`;

  const handleSaveWidget = async () => {
    if (!canAdmin || savingWidget) return;
    setSavingWidget(true);
    setWidgetNotice('');
    try {
      const res = await fetch('/api/widget/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          workspaceId,
          agentId: widgetAgentId,
          title: widgetTitle,
          primaryColor: widgetColor,
          logoUrl: widgetLogo,
          welcomeMessage: widgetWelcome,
          locale: widgetLocale,
        }),
      });
      if (res.ok) {
        setWidgetNotice('Widget configuré et sauvegardé sur le serveur.');
        await recordAuditLog({
          workspaceId,
          ownerId,
          actorEmail,
          action: 'widget.config_updated',
          target: widgetAgentId,
          details: `Titre "${widgetTitle}", couleur ${widgetColor}`,
        });
      }
    } finally {
      setSavingWidget(false);
    }
  };

  const handleCopySnippet = async () => {
    await navigator.clipboard.writeText(embedSnippet);
    setCopiedSnippet(true);
    window.setTimeout(() => setCopiedSnippet(false), 1800);
  };

  const handleLaunchWidgetPreview = () => {
    if (widgetPreviewLoaded || typeof document === 'undefined') return;
    const s = document.createElement('script');
    s.src = `${origin}/embed.js`;
    s.setAttribute('data-agent', widgetAgentId);
    s.setAttribute('data-workspace', workspaceId);
    s.setAttribute('data-color', widgetColor);
    s.setAttribute('data-title', widgetTitle);
    s.setAttribute('data-lang', widgetLocale);
    if (widgetLogo.trim()) s.setAttribute('data-logo', widgetLogo.trim());
    document.body.appendChild(s);
    setWidgetPreviewLoaded(true);
  };

  const handleSimulateInbound = async (channel: 'whatsapp' | 'telegram' | 'slack') => {
    setSimulatingInbound(channel);
    setInboundResult('');
    const sampleByChannel = {
      whatsapp: {
        name: 'Youssef El Amrani (WhatsApp)',
        text: 'Bonjour, quels sont vos délais de livraison et vos plans tarifaires ?',
      },
      telegram: {
        name: '@sarah_dev (Telegram)',
        text: 'Est-ce que votre API supporte les webhooks signés HMAC ?',
      },
      slack: {
        name: 'Équipe Ops #support (Slack)',
        text: 'Un client demande à parler à un conseiller humain urgent.',
      },
    }[channel];

    try {
      const res = await fetch(`/api/webhooks/inbound/${channel}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          workspaceId,
          name: sampleByChannel.name,
          text: sampleByChannel.text,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        event?: { botReply?: string; confidencePct?: number };
      };
      if (!res.ok || !data.ok) {
        setInboundResult(`Erreur ${channel} : ${data.error || 'échec'}`);
      } else {
        setInboundResult(
          `Webhook ${channel.toUpperCase()} reçu & traité (${data.event?.confidencePct ?? 90}% conf.) -> synchronisé dans la Boîte unifiée.`
        );
      }
    } catch {
      setInboundResult(`Impossible de joindre /api/webhooks/inbound/${channel}.`);
    } finally {
      setSimulatingInbound('');
    }
  };

  const handleSaveChannel = async (ch: ChannelConfig, nextEnabled?: boolean) => {
    if (!canAdmin) return;
    const path = `workspaces/${workspaceId}/channels/${ch.id}`;
    const nextUrl = editingUrls[ch.id] !== undefined ? editingUrls[ch.id] : ch.webhookUrl;
    try {
      await updateDoc(doc(db, 'workspaces', workspaceId, 'channels', ch.id), {
        enabled: nextEnabled !== undefined ? nextEnabled : ch.enabled,
        webhookUrl: nextUrl.trim().slice(0, 500),
        hmacPrefix: ch.hmacPrefix || 'whsec_syn_',
        verified: ch.verified,
        updatedAt: serverTimestamp(),
      });
      await recordAuditLog({
        workspaceId,
        ownerId,
        actorEmail,
        action: 'channel.updated',
        target: ch.channel,
        details: `Statut ${nextEnabled !== undefined ? (nextEnabled ? 'actif' : 'désactivé') : 'sauvegardé'}`,
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  };

  const handleTestWebhook = async (ch: ChannelConfig) => {
    setTestingChannel(ch.channel);
    setTestError('');
    setTestOutput(null);
    const webhookUrl = editingUrls[ch.id] !== undefined ? editingUrls[ch.id] : ch.webhookUrl;

    try {
      const res = await fetch(`/api/webhooks/test/${ch.channel}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          webhookUrl: webhookUrl.trim(),
          signingSecret: signingSecret.trim(),
          sampleMessage: `Vérification HMAC-SHA256 sur ${ch.channel}`,
        }),
      });
      const data = (await res.json()) as {
        error?: string;
        channel?: string;
        signature?: string;
        verified?: boolean;
        payload?: unknown;
        remoteStatus?: { delivered: boolean; detail: string };
      };
      if (!res.ok || !data.signature) {
        setTestError(data.error || 'Échec du test webhook.');
        return;
      }

      setTestOutput({
        channel: data.channel || ch.channel,
        signature: data.signature,
        verified: Boolean(data.verified),
        payload: data.payload,
        remoteStatus: data.remoteStatus || { delivered: false, detail: 'Vérifié.' },
      });

      if (canAdmin && data.verified) {
        await updateDoc(doc(db, 'workspaces', workspaceId, 'channels', ch.id), {
          enabled: ch.enabled,
          webhookUrl: webhookUrl.trim().slice(0, 500),
          hmacPrefix: ch.hmacPrefix || 'whsec_syn_',
          verified: true,
          updatedAt: serverTimestamp(),
        });
      }
    } catch {
      setTestError('Impossible de joindre le service webhook.');
    } finally {
      setTestingChannel('');
    }
  };

  return (
    <div className="space-y-6">
      {/* 1-Line Embeddable Web Widget Builder */}
      <div className="glass-card rounded-2xl p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <Code2 className="h-5 w-5 text-violet-600 dark:text-violet-400" />
            <div>
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Widget Web Embarquable en 1 ligne (embed.js)
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Collez cette balise sur n’importe quel site HTML/React/Shopify : streaming SSE, citations RAG et dictée vocale inclus.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleLaunchWidgetPreview}
            disabled={widgetPreviewLoaded}
            className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-500/40 bg-cyan-500/10 px-3.5 py-2 text-xs font-semibold text-cyan-700 hover:bg-cyan-500/20 disabled:opacity-60 dark:text-cyan-300"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>{widgetPreviewLoaded ? 'Widget actif en bas à droite' : 'Prévisualiser le widget'}</span>
          </button>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
              Agent connecté
            </label>
            <select
              value={widgetAgentId}
              onChange={(e) => setWidgetAgentId(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 dark:border-white/15 dark:bg-slate-950 dark:text-white"
            >
              {agents.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
              Titre de la fenêtre
            </label>
            <input
              type="text"
              value={widgetTitle}
              onChange={(e) => setWidgetTitle(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 dark:border-white/15 dark:bg-slate-950 dark:text-white"
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                Couleur
              </label>
              <input
                type="color"
                value={widgetColor}
                onChange={(e) => setWidgetColor(e.target.value)}
                className="mt-1 h-9 w-full cursor-pointer rounded-xl border border-slate-300 bg-white p-1 dark:border-white/15 dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                Langue
              </label>
              <select
                value={widgetLocale}
                onChange={(e) =>
                  setWidgetLocale(e.target.value as 'auto' | 'fr' | 'ar' | 'en')
                }
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-900 dark:border-white/15 dark:bg-slate-950 dark:text-white"
              >
                <option value="auto">Auto</option>
                <option value="fr">FR</option>
                <option value="ar">AR (RTL)</option>
                <option value="en">EN</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
              URL du logo (HTTPS, optionnel)
            </label>
            <input
              type="url"
              value={widgetLogo}
              onChange={(e) => setWidgetLogo(e.target.value)}
              placeholder="https://votre-site.com/logo.png"
              className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 dark:border-white/15 dark:bg-slate-950 dark:text-white"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
              Message d’accueil
            </label>
            <input
              type="text"
              value={widgetWelcome}
              onChange={(e) => setWidgetWelcome(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 dark:border-white/15 dark:bg-slate-950 dark:text-white"
            />
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-950 p-3.5">
          <code className="flex-1 break-all font-mono text-[11px] text-cyan-300">
            {embedSnippet}
          </code>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCopySnippet}
              className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/20"
            >
              {copiedSnippet ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              <span>{copiedSnippet ? 'Copié' : 'Copier'}</span>
            </button>
            {canAdmin && (
              <button
                type="button"
                disabled={savingWidget}
                onClick={handleSaveWidget}
                className="inline-flex items-center gap-1.5 rounded-lg bg-violet-600 px-3 py-1.5 text-xs font-semibold text-white"
              >
                <Save className="h-3.5 w-3.5" />
                <span>{savingWidget ? 'Sauvegarde…' : 'Publier config'}</span>
              </button>
            )}
          </div>
        </div>
        {widgetNotice && (
          <p className="mt-2 text-xs font-medium text-emerald-600 dark:text-emerald-400">
            {widgetNotice}
          </p>
        )}
      </div>

      {/* Inbound Webhooks Card (WhatsApp Cloud, Telegram, Slack) */}
      <div className="glass-card rounded-2xl p-6">
        <div className="flex items-center gap-2.5">
          <MessageSquarePlus className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
          <div>
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Endpoints Webhooks Entrants (WhatsApp Cloud, Telegram, Slack)
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Vérification de signature cryptographique, exécution IA + RAG automatique et synchronisation temps réel dans la Boîte unifiée.
            </p>
          </div>
        </div>

        <div className="mt-4 grid gap-3 md:grid-cols-3">
          {(['whatsapp', 'telegram', 'slack'] as const).map((ch) => (
            <div
              key={ch}
              className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white/80 p-3.5 dark:border-white/10 dark:bg-white/[0.03]"
            >
              <div>
                <p className="font-display text-xs font-bold uppercase text-slate-900 dark:text-white">
                  {ch} Inbound
                </p>
                <code className="mt-1 block break-all font-mono text-[10px] text-slate-500 dark:text-slate-400">
                  {origin}/api/webhooks/inbound/{ch}
                </code>
              </div>
              <button
                type="button"
                disabled={simulatingInbound === ch}
                onClick={() => void handleSimulateInbound(ch)}
                className="mt-3 inline-flex items-center justify-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-300"
              >
                <span>
                  {simulatingInbound === ch
                    ? 'Réception en cours…'
                    : `Simuler message ${ch}`}
                </span>
              </button>
            </div>
          ))}
        </div>

        {inboundResult && (
          <p className="mt-3 text-xs font-medium text-emerald-600 dark:text-emerald-400">
            {inboundResult}
          </p>
        )}
      </div>

      {/* Outbound HMAC Configurator */}
      <div className="glass-card flex flex-wrap items-center justify-between gap-4 rounded-2xl p-5">
        <div className="flex items-center gap-3">
          <Webhook className="h-5 w-5 text-cyan-600 dark:text-cyan-400" />
          <div>
            <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
              Webhooks Sortants &amp; Signature HMAC-SHA256
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Chaque événement sortant est signé via{' '}
              <span className="font-mono">X-Synapse-Signature-256</span>.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
            Secret de test :
          </label>
          <input
            type="text"
            value={signingSecret}
            onChange={(e) => setSigningSecret(e.target.value)}
            className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 font-mono text-xs text-slate-900 dark:border-white/15 dark:bg-slate-950 dark:text-white"
          />
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {channels.map((ch) => {
          const info = CHANNEL_LABELS[ch.channel] || { title: ch.channel, subtitle: '' };
          const currentUrl = editingUrls[ch.id] !== undefined ? editingUrls[ch.id] : ch.webhookUrl;
          return (
            <div key={ch.id} className="glass-card flex flex-col justify-between rounded-2xl p-5">
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <Radio
                        className={`h-4 w-4 ${ch.enabled ? 'text-emerald-500' : 'text-slate-400'}`}
                      />
                      <h4 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                        {info.title}
                      </h4>
                    </div>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      {info.subtitle}
                    </p>
                  </div>

                  <button
                    type="button"
                    disabled={!canAdmin}
                    onClick={() => handleSaveChannel(ch, !ch.enabled)}
                    className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                      ch.enabled
                        ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                        : 'border border-slate-300 text-slate-500 dark:border-white/15 dark:text-slate-400'
                    }`}
                  >
                    {ch.enabled ? 'Actif' : 'Désactivé'}
                  </button>
                </div>

                <div className="mt-4">
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                    Endpoint Webhook sortant (optionnel)
                  </label>
                  <input
                    type="url"
                    disabled={!canAdmin}
                    value={currentUrl}
                    onChange={(e) =>
                      setEditingUrls((prev) => ({ ...prev, [ch.id]: e.target.value }))
                    }
                    placeholder={`https://votre-serveur.com/webhooks/${ch.channel}`}
                    className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 dark:border-white/15 dark:bg-slate-950 dark:text-white"
                  />
                </div>
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-3 dark:border-white/10">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-600 dark:text-slate-300">
                  {ch.verified ? (
                    <>
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                      <span>HMAC vérifié</span>
                    </>
                  ) : (
                    <span>En attente de vérification</span>
                  )}
                </span>

                <div className="flex items-center gap-2">
                  {canAdmin && (
                    <button
                      type="button"
                      onClick={() => handleSaveChannel(ch)}
                      className="inline-flex items-center gap-1 rounded-xl border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:border-white/15 dark:text-slate-200"
                    >
                      <Save className="h-3.5 w-3.5" />
                      <span>Sauver</span>
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={testingChannel === ch.channel}
                    onClick={() => handleTestWebhook(ch)}
                    className="inline-flex items-center gap-1 rounded-xl bg-violet-600 px-3 py-1.5 text-xs font-semibold text-white"
                  >
                    <ShieldCheck className="h-3.5 w-3.5" />
                    <span>
                      {testingChannel === ch.channel ? 'Signature…' : 'Tester HMAC'}
                    </span>
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {testError && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-4 text-xs text-rose-600 dark:text-rose-300">
          {testError}
        </div>
      )}

      {testOutput && (
        <div className="glass-card space-y-2 rounded-2xl p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-display text-sm font-bold text-slate-900 dark:text-white">
              Résultat du test HMAC ({testOutput.channel})
            </p>
            <span className="rounded-lg bg-emerald-500/15 px-2.5 py-1 font-mono text-xs font-semibold text-emerald-700 dark:text-emerald-300">
              {testOutput.verified ? 'Signature vérifiée' : 'Non vérifiée'}
            </span>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-300">
            {testOutput.remoteStatus.detail}
          </p>
          <pre className="max-h-56 overflow-auto rounded-xl bg-slate-950 p-4 font-mono text-[11px] text-cyan-300">
            {JSON.stringify(
              { signature: testOutput.signature, payload: testOutput.payload },
              null,
              2
            )}
          </pre>
        </div>
      )}
    </div>
  );
}
