import 'dotenv/config';
import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import net from 'node:net';
import express from 'express';
import type { Request, Response } from 'express';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import {
  ackInboundEvents,
  applyRateLimitHeaders,
  applyWorkspaceBillingPlan,
  checkRateLimit,
  consumeWorkspaceQuota,
  findDefaultWorkspaceId,
  getApiKey,
  getApiKeyCount,
  getInboundEvents,
  getSecurityMetrics,
  getWidgetConfig,
  getWorkspaceAgents,
  getWorkspaceChunks,
  getWorkspaceRuntime,
  pushInboundEvent,
  recordConfidenceAndApiMetric,
  registerApiKey,
  registerApiKeysBulk,
  revokeApiKey,
  saveWidgetConfig,
  syncWorkspaceRuntime,
  type ApiKeyRecord,
} from './state.ts';
import {
  cosineSimilarity,
  detectLanguageCode,
  prepareWorkflowExecution,
  resolveGroqModels,
  streamGeminiWithFallback,
} from './workflow.ts';
import { buildEmbedWidgetScript } from './widget.ts';

const DEFAULT_PORT = Number(process.env.PORT || 3000);

// Lazy-initialized Gemini client — strictly server-side
let geminiClient: GoogleGenAI | null = null;

function tryGetGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  if (!geminiClient) {
    geminiClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return geminiClient;
}

function getGeminiClient(): GoogleGenAI {
  const client = tryGetGeminiClient();
  if (!client) {
    throw new Error('GEMINI_API_KEY non configurée sur le serveur.');
  }
  return client;
}

function getOptionalChatClient(): GoogleGenAI | null {
  const client = tryGetGeminiClient();
  if (!client && !process.env.GROQ_API_KEY?.trim()) {
    throw new Error('GEMINI_API_KEY non configurée sur le serveur.');
  }
  return client;
}

function isTransientUpstreamError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return (
    msg.includes('503') ||
    msg.includes('429') ||
    msg.includes('UNAVAILABLE') ||
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('high demand') ||
    msg.includes('TIMEOUT_503')
  );
}

function extractReadableError(err: unknown, fallback = 'Erreur du moteur IA.'): string {
  const raw = err instanceof Error ? err.message : String(err || fallback);
  if (
    raw.includes('high demand') ||
    raw.includes('UNAVAILABLE') ||
    raw.includes('"code": 503') ||
    raw.includes('"code":503')
  ) {
    return 'Le moteur IA est temporairement saturé. Veuillez réessayer dans quelques secondes.';
  }
  if (raw.includes('RESOURCE_EXHAUSTED') || raw.includes('"code": 429') || raw.includes('"code":429')) {
    return 'Limite de requêtes Gemini atteinte. Réessayez dans un instant.';
  }
  try {
    const jsonStart = raw.indexOf('{');
    const jsonCandidate = jsonStart >= 0 ? raw.slice(jsonStart) : raw;
    const parsed = JSON.parse(jsonCandidate) as { error?: { message?: string } };
    if (parsed?.error?.message) {
      return parsed.error.message;
    }
  } catch {
    // Not raw JSON
  }
  return raw || fallback;
}

async function withRetry<T>(fn: () => Promise<T>, maxRetries = 2): Promise<T> {
  let lastErr: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      if (!isTransientUpstreamError(err) || attempt === maxRetries) break;
      await new Promise((r) => setTimeout(r, 400 * (attempt + 1)));
    }
  }
  throw lastErr;
}

function withTimeout<T>(promise: Promise<T>, ms = 10000): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('TIMEOUT_503 high demand')), ms);
    promise.then(
      (val) => {
        clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

const DEMO_CACHE_TTL_MS = 5 * 60_000;
const demoResponseCache = new Map<
  string,
  { text: string; model: string; language: 'FR' | 'AR' | 'EN'; confidencePct: number; expiresAt: number }
>();

function getDemoCacheKey(params: {
  message: string;
  channel: string;
  history?: unknown[];
  workspaceId?: string;
  systemPrompt?: string;
  ragChunks?: unknown[];
  flowNodes?: unknown[];
}): string | null {
  if (
    params.workspaceId ||
    params.systemPrompt ||
    (Array.isArray(params.history) && params.history.length > 0) ||
    (Array.isArray(params.ragChunks) && params.ragChunks.length > 0) ||
    (Array.isArray(params.flowNodes) && params.flowNodes.length > 0)
  ) {
    return null;
  }
  return `${params.channel.toLowerCase()}::${params.message.toLowerCase().replace(/\s+/g, ' ').trim()}`;
}

function readDemoCache(key: string | null) {
  if (!key) return null;
  const hit = demoResponseCache.get(key);
  if (!hit) return null;
  if (Date.now() > hit.expiresAt) {
    demoResponseCache.delete(key);
    return null;
  }
  return hit;
}

function writeDemoCache(
  key: string | null,
  value: { text: string; model: string; language: 'FR' | 'AR' | 'EN'; confidencePct: number }
) {
  if (!key || !value.text) return;
  if (demoResponseCache.size >= 80) {
    const oldest = demoResponseCache.keys().next().value;
    if (oldest) demoResponseCache.delete(oldest);
  }
  demoResponseCache.set(key, { ...value, expiresAt: Date.now() + DEMO_CACHE_TTL_MS });
}

async function generateWithGroqFallback(
  contents: Array<{ role: 'user' | 'model'; parts: Array<{ text: string }> }>,
  systemInstruction: string
): Promise<{ text: string; model: string }> {
  const groqKey = process.env.GROQ_API_KEY?.trim();
  if (!groqKey) {
    throw new Error('GROQ_API_KEY non configurée.');
  }
  const messages = [
    { role: 'system', content: systemInstruction },
    ...contents.map((c) => ({
      role: c.role === 'model' ? 'assistant' : 'user',
      content: c.parts.map((p) => p.text).join('\n'),
    })),
  ];

  const groqModels = await resolveGroqModels(groqKey);
  let lastErr: unknown = null;
  for (const groqModel of groqModels) {
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 8000);
      const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        signal: ctrl.signal,
        headers: {
          Authorization: `Bearer ${groqKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: groqModel,
          messages,
          temperature: 0.4,
          max_tokens: 700,
        }),
      });
      clearTimeout(timer);
      if (!res.ok) {
        const txt = await res.text().catch(() => '');
        throw new Error(txt || `Groq HTTP ${res.status}`);
      }
      const data = (await res.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      const text = data.choices?.[0]?.message?.content?.trim() || '';
      if (text) return { text, model: `groq/${groqModel}` };
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr || new Error('Groq indisponible.');
}

async function generateTextWithFallback(
  ai: GoogleGenAI | null,
  contents: Array<{ role: 'user' | 'model'; parts: Array<{ text: string }> }>,
  systemInstruction: string
): Promise<{ text: string; model: string }> {
  const hasGroq = Boolean(process.env.GROQ_API_KEY?.trim());
  let primaryErr: unknown = null;

  if (ai) {
    const maxAttempts = hasGroq ? 1 : 2;
    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      try {
        const response = await withTimeout(
          ai.models.generateContent({
            model: 'gemini-3.1-flash-lite',
            contents,
            config: {
              systemInstruction,
              thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
            },
          }),
          hasGroq ? 4500 : 6000
        );
        return { text: response.text?.trim() || '', model: 'gemini-3.1-flash-lite' };
      } catch (err) {
        primaryErr = err;
        if (!isTransientUpstreamError(err) && !hasGroq) throw err;
        if (attempt === 0 && maxAttempts > 1 && isTransientUpstreamError(err)) {
          await new Promise((r) => setTimeout(r, 400));
        } else {
          break;
        }
      }
    }

    if (!hasGroq && isTransientUpstreamError(primaryErr)) {
      try {
        const fallbackResponse = await withTimeout(
          ai.models.generateContent({
            model: 'gemini-4-hydrogen',
            contents,
            config: {
              systemInstruction,
              thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            },
          }),
          7000
        );
        return { text: fallbackResponse.text?.trim() || '', model: 'gemini-4-hydrogen' };
      } catch (fallbackErr) {
        primaryErr = fallbackErr;
      }
    }
  }

  if (hasGroq) {
    return generateWithGroqFallback(contents, systemInstruction);
  }

  throw primaryErr || new Error('TIMEOUT_503 high demand');
}

async function extractPdfTextWithGemini(ai: GoogleGenAI, base64Pdf: string): Promise<string> {
  const parts = [
    {
      inlineData: {
        mimeType: 'application/pdf',
        data: base64Pdf,
      },
    },
    {
      text: 'Extrais fidèlement tout le contenu textuel utile de ce document PDF dans sa langue d’origine. Préserve les titres, sections, clauses et chiffres importants. Ne résume pas et n’ajoute aucun commentaire externe.',
    },
  ];

  try {
    const response = await withRetry(
      () =>
        ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: { parts },
          config: { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } },
        }),
      1
    );
    return response.text?.trim() || '';
  } catch (primaryErr) {
    if (!isTransientUpstreamError(primaryErr)) {
      throw primaryErr;
    }
    const fallbackResponse = await withRetry(
      () =>
        ai.models.generateContent({
          model: 'gemini-3.1-flash-lite',
          contents: { parts },
          config: { thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL } },
        }),
      1
    );
    return fallbackResponse.text?.trim() || '';
  }
}

async function extractUrlViaGeminiUrlContext(
  ai: GoogleGenAI,
  targetUrl: string
): Promise<{ ok: boolean; text: string }> {
  const prompt = `Accède à cette URL et extrais fidèlement son contenu textuel principal (titres, sections, conditions, informations clés) dans sa langue d'origine, sans commentaire introductif : ${targetUrl}\nSi tu ne parviens pas à accéder au contenu de l'URL, réponds uniquement par : URL_UNREACHABLE`;

  const runWithModel = async (model: 'gemini-4-hydrogen' | 'gemini-3.1-flash-lite') =>
    ai.models.generateContent({
      model,
      contents: prompt,
      config: {
        tools: [{ urlContext: {} }],
        thinkingConfig: {
          thinkingLevel: model === 'gemini-4-hydrogen' ? ThinkingLevel.LOW : ThinkingLevel.MINIMAL,
        },
      },
    });

  let response;
  try {
    response = await withRetry(() => runWithModel('gemini-4-hydrogen'), 1);
  } catch (primaryErr) {
    if (!isTransientUpstreamError(primaryErr)) {
      return { ok: false, text: '' };
    }
    try {
      response = await withRetry(() => runWithModel('gemini-3.1-flash-lite'), 1);
    } catch {
      return { ok: false, text: '' };
    }
  }

  const candidate = response.candidates?.[0] as
    | {
        urlContextMetadata?: {
          urlMetadata?: Array<{ urlRetrievalStatus?: string }>;
        };
      }
    | undefined;
  const metaList = candidate?.urlContextMetadata?.urlMetadata;
  if (Array.isArray(metaList) && metaList.length > 0) {
    const anySuccess = metaList.some(
      (m) => m.urlRetrievalStatus === 'URL_RETRIEVAL_STATUS_SUCCESS'
    );
    if (!anySuccess) {
      return { ok: false, text: '' };
    }
  }

  const text = (response.text || '').trim();
  if (
    !text ||
    text.includes('URL_UNREACHABLE') ||
    text.length < 80 ||
    /^(je ne peux pas|i cannot|impossible d['’]accéder|unable to access)/i.test(text)
  ) {
    return { ok: false, text: '' };
  }

  return { ok: true, text };
}

// Server-side authoritative billing price catalog (in Tunisian Dinars / millimes: 1 DT = 1000 millimes)
const PLAN_CATALOG: Record<
  'starter' | 'pro' | 'enterprise',
  { name: string; monthlyTnd: number; yearlyTnd: number; monthlyMillimes: number; yearlyMillimes: number; quota: number }
> = {
  starter: { name: 'TuniFlow Starter', monthlyTnd: 19, yearlyTnd: 180, monthlyMillimes: 19000, yearlyMillimes: 180000, quota: 10000 },
  pro: { name: 'TuniFlow Pro', monthlyTnd: 49, yearlyTnd: 468, monthlyMillimes: 49000, yearlyMillimes: 468000, quota: 100000 },
  enterprise: { name: 'TuniFlow Enterprise', monthlyTnd: 149, yearlyTnd: 1428, monthlyMillimes: 149000, yearlyMillimes: 1428000, quota: 1000000 },
};

function isPrivateOrDisallowedIp(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const parts = ip.split('.').map(Number);
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a >= 224) return true;
    return false;
  }
  if (net.isIPv6(ip)) {
    const lower = ip.toLowerCase();
    if (lower === '::1' || lower === '::') return true;
    if (lower.startsWith('fc') || lower.startsWith('fd')) return true;
    if (lower.startsWith('fe80')) return true;
    if (lower.startsWith('::ffff:')) {
      return isPrivateOrDisallowedIp(lower.replace('::ffff:', ''));
    }
    return false;
  }
  return true;
}

async function assertSafePublicUrl(rawUrl: string): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error('URL invalide.');
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Seuls les protocoles HTTP et HTTPS sont autorisés.');
  }
  const hostname = parsed.hostname.toLowerCase();
  if (
    hostname === 'localhost' ||
    hostname.endsWith('.local') ||
    hostname.endsWith('.internal') ||
    hostname.endsWith('.localhost')
  ) {
    throw new Error('Hôte interne ou local non autorisé.');
  }
  if (net.isIP(hostname)) {
    if (isPrivateOrDisallowedIp(hostname)) {
      throw new Error('Adresse IP privée ou réservée non autorisée.');
    }
    return parsed;
  }
  const records = await dns.lookup(hostname, { all: true });
  if (!records || records.length === 0) {
    throw new Error('Impossible de résoudre le nom de domaine.');
  }
  for (const rec of records) {
    if (isPrivateOrDisallowedIp(rec.address)) {
      throw new Error('Résolution DNS vers une adresse privée bloquée.');
    }
  }
  return parsed;
}

function stripHtmlToText(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ')
    .trim();
}

function chunkText(text: string, chunkSize = 550, overlap = 80, maxChunks = 24): string[] {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!clean) return [];
  const chunks: string[] = [];
  let start = 0;
  while (start < clean.length && chunks.length < maxChunks) {
    const end = Math.min(start + chunkSize, clean.length);
    chunks.push(clean.slice(start, end).trim());
    if (end >= clean.length) break;
    start = Math.max(0, end - overlap);
  }
  return chunks;
}

function hashApiKey(rawKey: string): string {
  return crypto.createHash('sha256').update(rawKey).digest('hex');
}

function getClientIp(req: Request): string {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.trim()) {
    return fwd.split(',')[0].trim();
  }
  return req.ip || req.socket.remoteAddress || 'unknown';
}

function verifyStripeSignature(rawBody: Buffer, sigHeader: string, secret: string): boolean {
  const parts = sigHeader.split(',').reduce<Record<string, string>>((acc, item) => {
    const [k, v] = item.split('=');
    if (k && v) acc[k.trim()] = v.trim();
    return acc;
  }, {});
  const ts = parts.t;
  const v1 = parts.v1;
  if (!ts || !v1) return false;
  const ageSec = Math.abs(Math.floor(Date.now() / 1000) - Number(ts));
  if (!Number.isFinite(ageSec) || ageSec > 300) return false;
  const expected = crypto
    .createHmac('sha256', secret)
    .update(`${ts}.${rawBody.toString('utf8')}`)
    .digest('hex');
  if (expected.length !== v1.length) return false;
  return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(v1));
}

function captureRawJson(req: Request, res: Response, buf: Buffer): void {
  if (buf && buf.length > 0) {
    (req as Request & { rawBody?: Buffer }).rawBody = buf;
  }
  void res;
}

export function createApiApp(portHint = DEFAULT_PORT): express.Express {
  const PORT = portHint;
  const app = express();

  // Normalize Netlify Functions base path when invoked behind /.netlify/functions/api
  app.use((req, _res, next) => {
    if (req.url.startsWith("/.netlify/functions/api")) {
      req.url = req.url.replace(/^\/\.netlify\/functions\/api/, "") || "/";
    }
    next();
  });

  // Stripe Webhook must validate raw body signature
  app.post(
    '/api/billing/webhook',
    express.raw({ type: 'application/json', limit: '1mb' }),
    (req: Request, res: Response) => {
      try {
        const rawBuf = Buffer.isBuffer(req.body) ? req.body : Buffer.from(JSON.stringify(req.body || {}));
        const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET?.trim();
        const sigHeader = String(req.headers['stripe-signature'] || '');

        if (webhookSecret) {
          if (!sigHeader || !verifyStripeSignature(rawBuf, sigHeader, webhookSecret)) {
            res.status(400).json({ error: 'Signature Stripe-Signature invalide.' });
            return;
          }
        }

        const event = JSON.parse(rawBuf.toString('utf8')) as {
          type?: string;
          data?: {
            object?: {
              metadata?: {
                workspaceId?: string;
                plan?: 'starter' | 'pro' | 'enterprise';
                billingCycle?: 'monthly' | 'annual';
              };
              status?: string;
            };
          };
        };

        const obj = event.data?.object;
        const workspaceId = obj?.metadata?.workspaceId || findDefaultWorkspaceId();
        const planKey =
          obj?.metadata?.plan && obj.metadata.plan in PLAN_CATALOG ? obj.metadata.plan : 'pro';
        const billingCycle = obj?.metadata?.billingCycle === 'monthly' ? 'monthly' : 'annual';
        const catalogItem = PLAN_CATALOG[planKey];

        if (workspaceId && (event.type === 'checkout.session.completed' || event.type === 'invoice.paid')) {
          const updated = applyWorkspaceBillingPlan(
            workspaceId,
            planKey,
            billingCycle,
            catalogItem.quota,
            'active'
          );
          recordConfidenceAndApiMetric(undefined, true);
          res.json({
            received: true,
            eventType: event.type,
            workspaceId,
            plan: updated.plan,
            billingStatus: updated.billingStatus,
            messageQuota: updated.messageQuota,
          });
          return;
        }

        if (workspaceId && event.type === 'customer.subscription.deleted') {
          const updated = applyWorkspaceBillingPlan(
            workspaceId,
            'starter',
            billingCycle,
            PLAN_CATALOG.starter.quota,
            'past_due'
          );
          res.json({
            received: true,
            eventType: event.type,
            workspaceId,
            plan: updated.plan,
            billingStatus: updated.billingStatus,
          });
          return;
        }

        res.json({ received: true, ignored: true, eventType: event.type || 'unknown' });
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Erreur webhook Stripe.';
        res.status(400).json({ error: message });
      }
    }
  );

  // Preserve rawBody for WhatsApp / Slack HMAC signature verification
  app.use(express.json({ limit: '10mb', verify: captureRawJson }));

  // 1. Health & Capability Status
  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
      groqConfigured: Boolean(process.env.GROQ_API_KEY?.trim()),
      stripeConfigured: Boolean(process.env.STRIPE_SECRET_KEY?.trim()),
      stripeWebhookConfigured: Boolean(process.env.STRIPE_WEBHOOK_SECRET?.trim()),
      emailConfigured: Boolean(process.env.RESEND_API_KEY?.trim()),
      whatsappConfigured: Boolean(process.env.WHATSAPP_ACCESS_TOKEN?.trim()),
      telegramConfigured: Boolean(process.env.TELEGRAM_BOT_TOKEN?.trim()),
      slackConfigured: Boolean(process.env.SLACK_SIGNING_SECRET?.trim()),
      activeKeysCount: getApiKeyCount(),
    });
  });

  // 1b. Workspace Runtime Sync & Server-Enforced Usage/Security Metrics
  app.post('/api/workspace/sync', (req: Request, res: Response) => {
    const body = req.body as {
      workspaceId?: string;
      ownerId?: string;
      plan?: 'starter' | 'pro' | 'enterprise';
      billingCycle?: 'monthly' | 'annual';
      billingStatus?: 'trial' | 'active' | 'past_due';
      messageQuota?: number;
      messagesUsed?: number;
      agents?: Parameters<typeof syncWorkspaceRuntime>[0]['agents'];
      chunks?: Parameters<typeof syncWorkspaceRuntime>[0]['chunks'];
    };
    if (!body?.workspaceId || typeof body.workspaceId !== 'string') {
      res.status(400).json({ error: 'workspaceId requis.' });
      return;
    }
    const synced = syncWorkspaceRuntime({
      workspaceId: body.workspaceId,
      ownerId: body.ownerId,
      plan: body.plan,
      billingCycle: body.billingCycle,
      billingStatus: body.billingStatus,
      messageQuota: body.messageQuota,
      messagesUsed: body.messagesUsed,
      agents: body.agents,
      chunks: body.chunks,
    });
    res.json({ ok: true, workspace: synced, securityMetrics: getSecurityMetrics() });
  });

  app.get('/api/workspace/usage', (req: Request, res: Response) => {
    const workspaceId = String(req.query.workspaceId || '');
    const runtime = workspaceId ? getWorkspaceRuntime(workspaceId) : undefined;
    res.json({
      workspace: runtime || null,
      securityMetrics: getSecurityMetrics(),
    });
  });

  // 1c. Public 1-Line Embeddable Web Widget Script & Config API (CORS allowed only on public embed endpoints)
  app.get('/embed.js', (req: Request, res: Response) => {
    const proto = req.headers['x-forwarded-proto'] || req.protocol || 'http';
    const host = req.headers['x-forwarded-host'] || req.headers.host || `localhost:${PORT}`;
    const origin = process.env.APP_URL?.trim() || `${proto}://${host}`;
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache');
    res.send(buildEmbedWidgetScript(origin));
  });

  app.options('/api/widget/*', (_req: Request, res: Response) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    res.status(204).end();
  });

  app.get('/api/widget/config/:agentId', (req: Request, res: Response) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    const agentId = String(req.params.agentId || 'agt_support_fr_ar');
    const cfg = getWidgetConfig(agentId);
    if (!cfg) {
      res.json({
        agentId,
        workspaceId: findDefaultWorkspaceId() || '',
        title: 'TuniFlow Copilot',
        primaryColor: '#7c3aed',
        logoUrl: '',
        welcomeMessage: 'Bonjour ! Comment puis-je vous aider aujourd’hui ?',
        locale: 'auto',
      });
      return;
    }
    res.json(cfg);
  });

  app.post('/api/widget/config', (req: Request, res: Response) => {
    const body = req.body as {
      workspaceId?: string;
      agentId?: string;
      title?: string;
      primaryColor?: string;
      logoUrl?: string;
      welcomeMessage?: string;
      locale?: 'auto' | 'fr' | 'ar' | 'en';
    };
    const agentId = (body.agentId || 'agt_support_fr_ar').trim().slice(0, 128);
    const workspaceId = (body.workspaceId || findDefaultWorkspaceId() || '').trim().slice(0, 128);
    const rawColor = (body.primaryColor || '#7c3aed').trim();
    const primaryColor = /^#[0-9a-fA-F]{6}$/.test(rawColor) ? rawColor : '#7c3aed';
    const rawLogo = (body.logoUrl || '').trim();
    const logoUrl = /^https?:\/\//i.test(rawLogo) ? rawLogo.slice(0, 500) : '';

    const saved = saveWidgetConfig({
      workspaceId,
      agentId,
      title: (body.title || 'TuniFlow Copilot').trim().slice(0, 80),
      primaryColor,
      logoUrl,
      welcomeMessage: (body.welcomeMessage || 'Bonjour ! Comment puis-je vous aider ?').trim().slice(0, 300),
      locale: body.locale === 'fr' || body.locale === 'ar' || body.locale === 'en' ? body.locale : 'auto',
    });
    res.json({ ok: true, config: saved });
  });

  app.post('/api/widget/chat', async (req: Request, res: Response) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    const started = Date.now();
    const rl = checkRateLimit(`widget:${getClientIp(req)}`, 40, 60_000);
    applyRateLimitHeaders(res, rl);
    if (!rl.allowed) {
      res.status(429).json({
        error: `Limite de requêtes atteinte. Réessayez dans ${rl.resetAfterSec}s.`,
      });
      return;
    }

    try {
      const body = req.body as {
        agentId?: string;
        workspaceId?: string;
        message?: string;
        locale?: string;
        history?: Array<{ role: 'user' | 'model'; text: string }>;
        stream?: boolean;
      };
      const message = typeof body.message === 'string' ? body.message.trim() : '';
      if (!message || message.length > 4000) {
        res.status(400).json({ error: 'Le message doit contenir entre 1 et 4000 caractères.' });
        return;
      }

      const agentId = (body.agentId || 'agt_support_fr_ar').trim();
      const widgetCfg = getWidgetConfig(agentId);
      const workspaceId =
        (body.workspaceId && body.workspaceId.trim()) ||
        widgetCfg?.workspaceId ||
        findDefaultWorkspaceId() ||
        '';

      const quotaCheck = consumeWorkspaceQuota(workspaceId, 1);
      if (!quotaCheck.allowed) {
        res.status(429).json({
          error: `Quota mensuel de messages atteint (${quotaCheck.used}/${quotaCheck.quota}). Passez au plan supérieur.`,
        });
        return;
      }

      const agents = workspaceId ? getWorkspaceAgents(workspaceId) : [];
      const agent = agents.find((a) => a.id === agentId) || agents[0];
      const chunks = workspaceId ? getWorkspaceChunks(workspaceId) : [];
      const ai = getOptionalChatClient();

      const prepared = await prepareWorkflowExecution({
        ai,
        message,
        history: body.history,
        channel: 'Web Widget Embed',
        systemPrompt: agent?.systemPrompt,
        ragChunks: chunks,
        flowNodes: agent?.flowNodes,
        flowEdges: agent?.flowEdges,
        assertSafeUrl: assertSafePublicUrl,
        locale: body.locale,
      });

      if (body.stream) {
        let sseStarted = false;
        const startSse = () => {
          if (sseStarted) return;
          sseStarted = true;
          res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
          res.setHeader('Cache-Control', 'no-cache, no-transform');
          res.setHeader('Connection', 'keep-alive');
          res.write(
            `event: meta\ndata: ${JSON.stringify({
              citations: prepared.citations,
              confidencePct: prepared.confidencePct,
              handoffTriggered: prepared.handoffTriggered,
              executionTrace: prepared.executionTrace,
              language: prepared.detectedLanguage,
            })}\n\n`
          );
        };

        let fullText = '';
        let usedModel = 'gemini-4-hydrogen';
        for await (const part of streamGeminiWithFallback(
          ai,
          prepared.contents,
          prepared.systemInstruction,
          isTransientUpstreamError
        )) {
          startSse();
          fullText += part.delta;
          usedModel = part.model;
          res.write(`event: token\ndata: ${JSON.stringify({ delta: part.delta })}\n\n`);
        }

        if (!sseStarted) {
          const fallback = await generateTextWithFallback(ai, prepared.contents, prepared.systemInstruction);
          fullText = fallback.text || 'Je n’ai pas pu formuler de réponse.';
          usedModel = fallback.model;
          startSse();
          res.write(`event: token\ndata: ${JSON.stringify({ delta: fullText })}\n\n`);
        }

        const latencyMs = Date.now() - started;
        recordConfidenceAndApiMetric(prepared.confidencePct, false);

        if (workspaceId) {
          pushInboundEvent({
            id: `inb_${crypto.randomBytes(5).toString('hex')}`,
            workspaceId,
            agentId: agent?.id || agentId,
            channel: 'web',
            visitorName: 'Visiteur Widget Web',
            userMessage: message,
            botReply: fullText.trim() || 'Réponse envoyée.',
            language: prepared.detectedLanguage,
            latencyMs,
            handoffTriggered: prepared.handoffTriggered,
            confidencePct: prepared.confidencePct,
            createdAt: new Date().toISOString(),
          });
        }

        res.write(
          `event: done\ndata: ${JSON.stringify({
            latencyMs,
            model: usedModel,
            language: prepared.detectedLanguage,
            confidencePct: prepared.confidencePct,
            citations: prepared.citations,
            quota: quotaCheck,
          })}\n\n`
        );
        res.end();
        return;
      }

      const result = await generateTextWithFallback(ai, prepared.contents, prepared.systemInstruction);
      const replyText = result.text || 'Je n’ai pas pu formuler de réponse.';
      const latencyMs = Date.now() - started;
      recordConfidenceAndApiMetric(prepared.confidencePct, false);

      res.json({
        text: replyText,
        language: detectLanguageCode(replyText),
        latencyMs,
        model: result.model,
        citations: prepared.citations,
        confidencePct: prepared.confidencePct,
        handoffTriggered: prepared.handoffTriggered,
        executionTrace: prepared.executionTrace,
        quota: quotaCheck,
      });
    } catch (err) {
      const message = extractReadableError(err, 'Erreur du widget IA.');
      const status = isTransientUpstreamError(err) || message.includes('GEMINI_API_KEY') ? 503 : 500;
      if (res.headersSent) {
        res.write(`event: error\ndata: ${JSON.stringify({ error: message })}\n\n`);
        res.end();
      } else {
        res.status(status).json({ error: message });
      }
    }
  });

  // 2. Real AI Chat Endpoint (Full Workflow Execution + RAG Citations + Confidence)
  app.post('/api/ai/chat', async (req: Request, res: Response) => {
    const started = Date.now();
    const rl = checkRateLimit(`ai:${getClientIp(req)}`, 30, 60_000);
    applyRateLimitHeaders(res, rl);
    if (!rl.allowed) {
      res.status(429).json({
        error: `Trop de requêtes IA. Réessayez dans ${rl.resetAfterSec}s.`,
      });
      return;
    }

    try {
      const body = req.body as {
        message?: string;
        history?: Array<{ role: 'user' | 'model'; text: string }>;
        channel?: string;
        systemPrompt?: string;
        ragChunks?: Array<{ docTitle?: string; text: string; score?: number; embedding?: number[] }>;
        flowNodes?: Parameters<typeof prepareWorkflowExecution>[0]['flowNodes'];
        flowEdges?: Parameters<typeof prepareWorkflowExecution>[0]['flowEdges'];
        workspaceId?: string;
        locale?: string;
      };

      const message = typeof body?.message === 'string' ? body.message.trim() : '';
      if (!message || message.length > 4000) {
        res.status(400).json({ error: 'Le message doit contenir entre 1 et 4000 caractères.' });
        return;
      }

      const quotaCheck = consumeWorkspaceQuota(body.workspaceId, 1);
      if (!quotaCheck.allowed) {
        res.status(429).json({
          error: `Quota mensuel atteint (${quotaCheck.used}/${quotaCheck.quota}).`,
        });
        return;
      }

      const ai = getOptionalChatClient();
      const channel = typeof body.channel === 'string' ? body.channel : 'Web Widget';
      const cacheKey = getDemoCacheKey({
        message,
        channel,
        history: body.history,
        workspaceId: body.workspaceId,
        systemPrompt: body.systemPrompt,
        ragChunks: body.ragChunks,
        flowNodes: body.flowNodes,
      });
      const cached = readDemoCache(cacheKey);
      if (cached) {
        recordConfidenceAndApiMetric(cached.confidencePct, false);
        res.json({
          text: cached.text,
          language: cached.language,
          latencyMs: Math.max(1, Date.now() - started),
          channel,
          model: cached.model,
          usedSources: [],
          citations: [],
          confidencePct: cached.confidencePct,
          handoffTriggered: false,
          executionTrace: [],
          detectedIntent: 'information_generale',
          quota: quotaCheck,
        });
        return;
      }

      const chunksSource =
        Array.isArray(body.ragChunks) && body.ragChunks.length > 0
          ? body.ragChunks
          : body.workspaceId
            ? getWorkspaceChunks(body.workspaceId)
            : [];

      const prepared = await prepareWorkflowExecution({
        ai,
        message,
        history: body.history,
        channel,
        systemPrompt: body.systemPrompt,
        ragChunks: chunksSource,
        flowNodes: body.flowNodes,
        flowEdges: body.flowEdges,
        assertSafeUrl: assertSafePublicUrl,
        locale: body.locale,
      });

      const result = await generateTextWithFallback(ai, prepared.contents, prepared.systemInstruction);
      const replyText = result.text || 'Je n’ai pas pu formuler de réponse.';
      const latencyMs = Date.now() - started;
      const language = detectLanguageCode(replyText);
      recordConfidenceAndApiMetric(prepared.confidencePct, false);
      writeDemoCache(cacheKey, {
        text: replyText,
        model: result.model,
        language,
        confidencePct: prepared.confidencePct,
      });

      res.json({
        text: replyText,
        language,
        latencyMs,
        channel,
        model: result.model,
        usedSources: prepared.citations.map((c) => c.docTitle),
        citations: prepared.citations,
        confidencePct: prepared.confidencePct,
        handoffTriggered: prepared.handoffTriggered,
        executionTrace: prepared.executionTrace,
        detectedIntent: prepared.detectedIntent,
        quota: quotaCheck,
      });
    } catch (err) {
      const message = extractReadableError(err, 'Erreur du moteur IA.');
      const status = isTransientUpstreamError(err) || message.includes('GEMINI_API_KEY') ? 503 : 500;
      res.status(status).json({ error: message });
    }
  });

  // 2b. Real-Time Streaming Chat Endpoint (SSE)
  app.post('/api/ai/chat/stream', async (req: Request, res: Response) => {
    const started = Date.now();
    const rl = checkRateLimit(`ai:${getClientIp(req)}`, 30, 60_000);
    applyRateLimitHeaders(res, rl);
    if (!rl.allowed) {
      res.status(429).json({
        error: `Trop de requêtes IA. Réessayez dans ${rl.resetAfterSec}s.`,
      });
      return;
    }

    try {
      const body = req.body as {
        message?: string;
        history?: Array<{ role: 'user' | 'model'; text: string }>;
        channel?: string;
        systemPrompt?: string;
        ragChunks?: Array<{ docTitle?: string; text: string; score?: number; embedding?: number[] }>;
        flowNodes?: Parameters<typeof prepareWorkflowExecution>[0]['flowNodes'];
        flowEdges?: Parameters<typeof prepareWorkflowExecution>[0]['flowEdges'];
        workspaceId?: string;
        locale?: string;
      };

      const message = typeof body?.message === 'string' ? body.message.trim() : '';
      if (!message || message.length > 4000) {
        res.status(400).json({ error: 'Le message doit contenir entre 1 et 4000 caractères.' });
        return;
      }

      const quotaCheck = consumeWorkspaceQuota(body.workspaceId, 1);
      if (!quotaCheck.allowed) {
        res.status(429).json({
          error: `Quota mensuel atteint (${quotaCheck.used}/${quotaCheck.quota}).`,
        });
        return;
      }

      const ai = getOptionalChatClient();
      const channel = typeof body.channel === 'string' ? body.channel : 'Web Widget';
      const cacheKey = getDemoCacheKey({
        message,
        channel,
        history: body.history,
        workspaceId: body.workspaceId,
        systemPrompt: body.systemPrompt,
        ragChunks: body.ragChunks,
        flowNodes: body.flowNodes,
      });
      const cached = readDemoCache(cacheKey);
      if (cached) {
        res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
        res.setHeader('Cache-Control', 'no-cache, no-transform');
        res.setHeader('Connection', 'keep-alive');
        res.write(
          `event: meta\ndata: ${JSON.stringify({
            citations: [],
            confidencePct: cached.confidencePct,
            handoffTriggered: false,
            executionTrace: [],
            detectedIntent: 'information_generale',
            language: cached.language,
            channel,
          })}\n\n`
        );
        res.write(`event: token\ndata: ${JSON.stringify({ delta: cached.text })}\n\n`);
        res.write(
          `event: done\ndata: ${JSON.stringify({
            latencyMs: Math.max(1, Date.now() - started),
            model: cached.model,
            language: cached.language,
            channel,
            citations: [],
            confidencePct: cached.confidencePct,
            handoffTriggered: false,
            executionTrace: [],
            quota: quotaCheck,
          })}\n\n`
        );
        res.end();
        return;
      }

      const chunksSource =
        Array.isArray(body.ragChunks) && body.ragChunks.length > 0
          ? body.ragChunks
          : body.workspaceId
            ? getWorkspaceChunks(body.workspaceId)
            : [];

      const prepared = await prepareWorkflowExecution({
        ai,
        message,
        history: body.history,
        channel,
        systemPrompt: body.systemPrompt,
        ragChunks: chunksSource,
        flowNodes: body.flowNodes,
        flowEdges: body.flowEdges,
        assertSafeUrl: assertSafePublicUrl,
        locale: body.locale,
      });

      let sseStarted = false;
      const startSse = () => {
        if (sseStarted) return;
        sseStarted = true;
        res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
        res.setHeader('Cache-Control', 'no-cache, no-transform');
        res.setHeader('Connection', 'keep-alive');
        res.write(
          `event: meta\ndata: ${JSON.stringify({
            citations: prepared.citations,
            confidencePct: prepared.confidencePct,
            handoffTriggered: prepared.handoffTriggered,
            executionTrace: prepared.executionTrace,
            detectedIntent: prepared.detectedIntent,
            language: prepared.detectedLanguage,
            channel,
          })}\n\n`
        );
      };

      let fullText = '';
      let usedModel = 'gemini-3.1-flash-lite';
      for await (const chunk of streamGeminiWithFallback(
        ai,
        prepared.contents,
        prepared.systemInstruction,
        isTransientUpstreamError
      )) {
        startSse();
        fullText += chunk.delta;
        usedModel = chunk.model;
        res.write(`event: token\ndata: ${JSON.stringify({ delta: chunk.delta })}\n\n`);
      }

      if (!sseStarted) {
        const fallback = await generateTextWithFallback(ai, prepared.contents, prepared.systemInstruction);
        fullText = fallback.text || 'Je n’ai pas pu formuler de réponse.';
        usedModel = fallback.model;
        startSse();
        res.write(`event: token\ndata: ${JSON.stringify({ delta: fullText })}\n\n`);
      }

      const latencyMs = Date.now() - started;
      const finalLang = detectLanguageCode(fullText || message);
      recordConfidenceAndApiMetric(prepared.confidencePct, false);
      writeDemoCache(cacheKey, {
        text: fullText,
        model: usedModel,
        language: finalLang,
        confidencePct: prepared.confidencePct,
      });

      res.write(
        `event: done\ndata: ${JSON.stringify({
          latencyMs,
          model: usedModel,
          language: finalLang,
          channel,
          citations: prepared.citations,
          confidencePct: prepared.confidencePct,
          handoffTriggered: prepared.handoffTriggered,
          executionTrace: prepared.executionTrace,
          quota: quotaCheck,
        })}\n\n`
      );
      res.end();
    } catch (err) {
      const message = extractReadableError(err, 'Erreur du streaming IA.');
      const status = isTransientUpstreamError(err) || message.includes('GEMINI_API_KEY') ? 503 : 500;
      if (res.headersSent) {
        res.write(`event: error\ndata: ${JSON.stringify({ error: message })}\n\n`);
        res.end();
      } else {
        res.status(status).json({ error: message });
      }
    }
  });

  // 2c. Audio / Voice Endpoints (gemini-3.5-transcribe & gemini-3.8-flash-lite-tts)
  app.options('/api/audio/*', (_req: Request, res: Response) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    res.status(204).end();
  });

  app.post('/api/audio/transcribe', async (req: Request, res: Response) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    const rl = checkRateLimit(`audio:${getClientIp(req)}`, 20, 60_000);
    applyRateLimitHeaders(res, rl);
    if (!rl.allowed) {
      res.status(429).json({ error: `Trop de requêtes audio. Réessayez dans ${rl.resetAfterSec}s.` });
      return;
    }

    try {
      const body = req.body as { audioBase64?: string; mimeType?: string };
      const rawB64 = typeof body.audioBase64 === 'string' ? body.audioBase64.trim() : '';
      const cleanB64 = rawB64.replace(/^data:audio\/[^;]+;base64,/i, '');
      if (!cleanB64 || cleanB64.length > 8_000_000) {
        res.status(400).json({ error: 'Audio invalide ou trop volumineux (max 6 Mo).' });
        return;
      }
      const allowedMimes = new Set(['audio/webm', 'audio/mp3', 'audio/mpeg', 'audio/wav', 'audio/ogg', 'audio/mp4']);
      const baseMime = (body.mimeType || 'audio/webm').split(';')[0].trim().toLowerCase();
      const mimeType = allowedMimes.has(baseMime) ? baseMime : 'audio/webm';

      const ai = getGeminiClient();
      const response = await withRetry(
        () =>
          ai.models.generateContent({
            model: 'gemini-3.5-transcribe',
            contents: {
              parts: [
                { inlineData: { mimeType, data: cleanB64 } },
                {
                  text: 'Transcris exactement cet enregistrement vocal dans sa langue d’origine (français, arabe ou anglais), sans commentaire additionnel.',
                },
              ],
            },
          }),
        1
      );

      const text = (response.text || '').trim();
      if (!text) {
        res.status(422).json({ error: 'Aucune parole détectée dans l’audio.' });
        return;
      }
      res.json({ text, language: detectLanguageCode(text), model: 'gemini-3.5-transcribe' });
    } catch (err) {
      const message = extractReadableError(err, 'Erreur de transcription audio.');
      res.status(isTransientUpstreamError(err) ? 503 : 500).json({ error: message });
    }
  });

  app.post('/api/audio/tts', async (req: Request, res: Response) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    const rl = checkRateLimit(`audio:${getClientIp(req)}`, 20, 60_000);
    applyRateLimitHeaders(res, rl);
    if (!rl.allowed) {
      res.status(429).json({ error: `Trop de requêtes vocales. Réessayez dans ${rl.resetAfterSec}s.` });
      return;
    }

    try {
      const body = req.body as { text?: string; voiceName?: string; style?: string };
      const text = typeof body.text === 'string' ? body.text.trim().slice(0, 1200) : '';
      if (!text) {
        res.status(400).json({ error: 'Texte requis pour la synthèse vocale.' });
        return;
      }

      const validVoices = new Set(['Puck', 'Charon', 'Kore', 'Fenrir', 'Zephyr']);
      const voiceName = body.voiceName && validVoices.has(body.voiceName) ? body.voiceName : 'Kore';
      const style = (body.style || 'Clear, warm, natural customer support assistant').slice(0, 120);

      const ai = getGeminiClient();
      const apiKey = process.env.GEMINI_API_KEY?.trim() || '';

      const attempts: Array<() => Promise<{ candidates?: Array<{ content?: { parts?: Array<{ inlineData?: { data?: string } }> } }> }>> = [
        () =>
          ai.models.generateContent({
            model: 'gemini-3.8-flash-lite-tts',
            contents: [
              {
                role: 'user',
                parts: [{ text, speechMetadata: { style } }],
              },
            ],
            config: {
              responseModalities: ['AUDIO'],
              speechConfig: {
                voiceConfig: {
                  prebuiltVoiceConfig: { voiceName },
                },
              },
            },
          }),
        () => {
          const alphaClient = new GoogleGenAI({
            apiKey,
            apiVersion: 'v1alpha',
            httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
          });
          return alphaClient.models.generateContent({
            model: 'gemini-3.8-flash-lite-tts',
            contents: [
              {
                role: 'user',
                parts: [{ text, speechMetadata: { style } }],
              },
            ],
            config: {
              responseModalities: ['AUDIO'],
              speechConfig: {
                voiceConfig: {
                  prebuiltVoiceConfig: { voiceName },
                },
              },
            },
          });
        },
        () =>
          ai.models.generateContent({
            model: 'gemini-3.8-flash-lite-tts',
            contents: [{ role: 'user', parts: [{ text }] }],
            config: {
              responseModalities: ['AUDIO'],
              speechConfig: {
                voiceConfig: {
                  prebuiltVoiceConfig: { voiceName },
                },
              },
            },
          }),
        () =>
          ai.models.generateContent({
            model: 'gemini-3.8-flash-lite-tts',
            contents: [{ role: 'user', parts: [{ text }] }],
            config: {
              responseModalities: ['AUDIO'],
            },
          }),
      ];

      let response: { candidates?: Array<{ content?: { parts?: Array<{ inlineData?: { data?: string } }> } }> } | null = null;
      let lastErr: unknown;

      for (const runAttempt of attempts) {
        try {
          response = await withRetry(runAttempt, 1);
          break;
        } catch (err) {
          lastErr = err;
          const msg = err instanceof Error ? err.message : String(err);
          const isSchemaMismatch =
            msg.includes('Cannot find field') ||
            msg.includes('Unknown name') ||
            msg.includes('INVALID_ARGUMENT');
          if (!isSchemaMismatch) {
            throw err;
          }
        }
      }

      if (!response) {
        throw lastErr || new Error('Échec de génération audio.');
      }

      const audioBase64 = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
      if (!audioBase64) {
        res.status(500).json({ error: 'Impossible de générer la piste audio.' });
        return;
      }
      res.json({
        audioBase64,
        mimeType: 'audio/wav',
        voiceName,
        model: 'gemini-3.8-flash-lite-tts',
      });
    } catch (err) {
      const message = extractReadableError(err, 'Erreur de synthèse vocale.');
      res.status(isTransientUpstreamError(err) ? 503 : 500).json({ error: message });
    }
  });

  // 3. RAG Document Ingestion & Real Vector Embeddings (gemini-embedding-2)
  app.post('/api/rag/ingest', async (req: Request, res: Response) => {
    try {
      const body = req.body as {
        title?: string;
        sourceType?: 'text' | 'url' | 'pdf' | 'notion';
        content?: string;
        url?: string;
        pdfBase64?: string;
      };

      const sourceType = body.sourceType || 'text';
      let rawText = typeof body.content === 'string' ? body.content.trim() : '';
      const ai = getGeminiClient();

      if (sourceType === 'pdf' && typeof body.pdfBase64 === 'string' && body.pdfBase64.trim()) {
        const cleanB64 = body.pdfBase64.replace(/^data:application\/pdf;base64,/i, '').trim();
        if (cleanB64.length > 7_500_000) {
          res.status(413).json({
            error: 'Le fichier PDF dépasse la limite autorisée de 5 Mo pour l’indexation.',
          });
          return;
        }
        const extractedPdf = await extractPdfTextWithGemini(ai, cleanB64);
        if (extractedPdf && extractedPdf.length >= 15) {
          rawText = rawText ? `${extractedPdf}\n\n${rawText}` : extractedPdf;
        }
      }

      if (sourceType === 'url') {
        const targetUrl = typeof body.url === 'string' ? body.url.trim() : '';
        const safeUrl = await assertSafePublicUrl(targetUrl);
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 9000);
        let directOk = false;
        let failureReason = '';

        try {
          const upstream = await fetch(safeUrl.toString(), {
            signal: controller.signal,
            redirect: 'follow',
            headers: {
              'User-Agent':
                'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
              Accept: 'text/html,application/xhtml+xml,application/pdf,*/*;q=0.8',
              'Accept-Language': 'fr-FR,fr;q=0.9,en;q=0.8',
            },
          });

          if (upstream.url) {
            await assertSafePublicUrl(upstream.url);
          }

          if (!upstream.ok) {
            failureReason = `HTTP ${upstream.status}`;
          } else {
            const contentType = (upstream.headers.get('content-type') || '').toLowerCase();
            const buf = Buffer.from(await upstream.arrayBuffer());
            const isPdf =
              contentType.includes('application/pdf') ||
              safeUrl.pathname.toLowerCase().endsWith('.pdf') ||
              buf.subarray(0, 5).toString('ascii') === '%PDF-';

            if (isPdf) {
              if (buf.length > 5 * 1024 * 1024) {
                res.status(413).json({
                  error:
                    'Le PDF distant dépasse 5 Mo. Téléchargez-le localement ou extrayez ses sections clés via « Fichier PDF / TXT ».',
                });
                return;
              }
              rawText = await extractPdfTextWithGemini(ai, buf.toString('base64'));
              directOk = rawText.length >= 15;
            } else {
              const html = buf.toString('utf8').slice(0, 150000);
              rawText = stripHtmlToText(html);
              directOk = rawText.length >= 15;
            }
          }
        } catch (fetchErr) {
          const isAbort =
            fetchErr instanceof Error &&
            (fetchErr.name === 'AbortError' || fetchErr.message.toLowerCase().includes('aborted'));
          failureReason = isAbort
            ? 'timeout'
            : fetchErr instanceof Error
              ? fetchErr.message
              : 'network_error';
        } finally {
          clearTimeout(timer);
        }

        if (!directOk) {
          const viaUrlContext = await extractUrlViaGeminiUrlContext(ai, safeUrl.toString());
          if (viaUrlContext.ok) {
            rawText = viaUrlContext.text;
          } else {
            const status = failureReason === 'timeout' ? 504 : 422;
            const detail =
              failureReason === 'timeout'
                ? `Le serveur distant (${safeUrl.hostname}) n’a pas répondu à temps ou bloque les requêtes automatisées.`
                : `Impossible de récupérer automatiquement le document sur ${safeUrl.hostname} (${failureReason || 'accès bloqué par le site distant'}).`;
            res.status(status).json({
              error: `${detail} Téléchargez le fichier sur votre appareil puis importez-le via l’onglet « Fichier PDF / TXT ».`,
            });
            return;
          }
        }
      }

      if (!rawText || rawText.length < 15) {
        res.status(400).json({ error: 'Contenu textuel insuffisant pour l’indexation vectorielle.' });
        return;
      }

      const chunksText = chunkText(rawText);

      // Generate embeddings in batches of 10
      const vectors: number[][] = [];
      for (let i = 0; i < chunksText.length; i += 10) {
        const batch = chunksText.slice(i, i + 10);
        const embedRes = await withRetry(() =>
          ai.models.embedContent({
            model: 'gemini-embedding-2',
            contents: batch,
            config: { outputDimensionality: 768 },
          })
        );
        const batchEmbeddings = embedRes.embeddings || [];
        for (const emb of batchEmbeddings) {
          vectors.push(Array.isArray(emb.values) ? emb.values : []);
        }
      }

      const chunks = chunksText.map((text, idx) => ({
        index: idx,
        text,
        embedding: vectors[idx] || [],
        tokenEstimate: Math.ceil(text.length / 4),
      }));

      res.json({
        title: (body.title || 'Document').slice(0, 120),
        sourceType,
        totalChars: rawText.length,
        chunksCount: chunks.length,
        embeddingModel: 'gemini-embedding-2',
        chunks,
      });
    } catch (err) {
      const isAbort =
        err instanceof Error &&
        (err.name === 'AbortError' || err.message.toLowerCase().includes('aborted'));
      const message = isAbort
        ? 'Délai d’attente dépassé lors de la récupération de la source. Essayez d’importer le document via l’onglet « Fichier PDF / TXT ».'
        : extractReadableError(err, 'Erreur d’indexation RAG.');
      const status = isAbort
        ? 504
        : isTransientUpstreamError(err) || message.includes('GEMINI_API_KEY')
          ? 503
          : 400;
      res.status(status).json({ error: message });
    }
  });

  // 4. RAG Vector Similarity Query
  app.post('/api/rag/query', async (req: Request, res: Response) => {
    try {
      const body = req.body as {
        query?: string;
        chunks?: Array<{ id?: string; docId?: string; docTitle?: string; text: string; embedding: number[] }>;
        topK?: number;
      };

      const query = typeof body.query === 'string' ? body.query.trim() : '';
      const chunks = Array.isArray(body.chunks) ? body.chunks : [];
      const topK = Math.min(Math.max(Number(body.topK || 4), 1), 10);

      if (!query) {
        res.status(400).json({ error: 'Requête de recherche requise.' });
        return;
      }
      if (chunks.length === 0) {
        res.json({ matches: [] });
        return;
      }

      const ai = getGeminiClient();
      const embedRes = await withRetry(() =>
        ai.models.embedContent({
          model: 'gemini-embedding-2',
          contents: [query],
          config: { outputDimensionality: 768 },
        })
      );
      const queryVec = embedRes.embeddings?.[0]?.values || [];
      const queryTerms = query
        .toLowerCase()
        .split(/\s+/)
        .filter((w) => w.length > 2);

      const scored = chunks
        .map((chunk) => {
          const vecScore =
            Array.isArray(chunk.embedding) && chunk.embedding.length > 0
              ? cosineSimilarity(queryVec, chunk.embedding)
              : 0.45;
          const lowerText = chunk.text.toLowerCase();
          const keywordHits = queryTerms.reduce((acc, term) => (lowerText.includes(term) ? acc + 0.06 : acc), 0);
          return {
            id: chunk.id,
            docId: chunk.docId,
            docTitle: chunk.docTitle || 'Document',
            text: chunk.text,
            score: Number(Math.min(0.99, vecScore + keywordHits).toFixed(4)),
          };
        })
        .sort((a, b) => b.score - a.score)
        .slice(0, topK);

      res.json({ matches: scored, model: 'gemini-embedding-2' });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Erreur de recherche vectorielle.';
      const status = message.includes('GEMINI_API_KEY') ? 503 : 500;
      res.status(status).json({ error: message });
    }
  });

  // 5. Leads & Transactional Email Dispatch
  app.post('/api/leads', async (req: Request, res: Response) => {
    try {
      const body = req.body as {
        email?: string;
        company?: string;
        mode?: 'trial' | 'demo';
        locale?: string;
      };
      const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
      const company = typeof body.company === 'string' ? body.company.trim().slice(0, 120) : '';
      const mode = body.mode === 'demo' ? 'demo' : 'trial';

      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        res.status(400).json({ error: 'Adresse email invalide.' });
        return;
      }

      const resendKey = process.env.RESEND_API_KEY?.trim();
      let emailDeliveryStatus: 'sent' | 'recorded_no_smtp' | 'failed' = 'recorded_no_smtp';

      if (resendKey) {
        const fromAddress = process.env.RESEND_FROM_EMAIL?.trim() || 'TuniFlow <onboarding@resend.dev>';
        const subject =
          mode === 'demo'
            ? 'Votre demande de démo personnalisée TuniFlow'
            : 'Bienvenue sur TuniFlow — Votre essai gratuit 14 jours';
        const html = `<div style="font-family:sans-serif;max-width:520px;margin:0 auto">
          <h2>TuniFlow</h2>
          <p>Bonjour${company ? ` (${company})` : ''},</p>
          <p>${
            mode === 'demo'
              ? 'Un ingénieur solutions a bien reçu votre demande de démo de 15 minutes.'
              : 'Votre espace d’essai gratuit de 14 jours (5 000 messages offerts) est prêt.'
          }</p>
          <p>Accédez au studio no-code dès maintenant depuis votre tableau de bord.</p>
        </div>`;

        const mailRes = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${resendKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            from: fromAddress,
            to: [email],
            subject,
            html,
          }),
        });
        emailDeliveryStatus = mailRes.ok ? 'sent' : 'failed';
      }

      res.json({
        ok: true,
        email,
        company,
        mode,
        emailDeliveryStatus,
        createdAt: new Date().toISOString(),
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Erreur d’enregistrement du lead.';
      res.status(500).json({ error: message });
    }
  });

  // 6. Billing & Local TND / Checkout Session
  app.post('/api/billing/checkout', async (req: Request, res: Response) => {
    try {
      const body = req.body as {
        plan?: 'starter' | 'pro' | 'enterprise';
        billingCycle?: 'monthly' | 'annual' | 'yearly';
        paymentMethod?: 'd17' | 'flouci_cib' | 'virement' | 'carte_internationale';
        workspaceId?: string;
        userEmail?: string;
      };

      const planKey = body.plan && body.plan in PLAN_CATALOG ? body.plan : 'pro';
      const billingCycle = body.billingCycle === 'monthly' ? 'monthly' : 'annual';
      const paymentMethod =
        body.paymentMethod === 'flouci_cib' ||
        body.paymentMethod === 'virement' ||
        body.paymentMethod === 'carte_internationale'
          ? body.paymentMethod
          : 'd17';
      const paymentLabels: Record<'d17' | 'flouci_cib' | 'virement' | 'carte_internationale', string> = {
        d17: 'D17 / e-Dinar',
        flouci_cib: 'Flouci / Carte CIB',
        virement: 'Virement bancaire (DT)',
        carte_internationale: 'Carte internationale',
      };
      const catalogItem = PLAN_CATALOG[planKey];
      const amountTnd = billingCycle === 'annual' ? catalogItem.yearlyTnd : catalogItem.monthlyTnd;
      const stripeKey = process.env.STRIPE_SECRET_KEY?.trim();

      if (stripeKey && paymentMethod === 'carte_internationale') {
        const origin = process.env.APP_URL?.trim() || `http://localhost:${PORT}`;
        const params = new URLSearchParams();
        params.set('mode', 'subscription');
        params.set('success_url', `${origin}/?billing=success&plan=${planKey}`);
        params.set('cancel_url', `${origin}/?billing=cancelled`);
        if (body.userEmail) params.set('customer_email', body.userEmail);
        if (body.workspaceId) params.set('metadata[workspaceId]', body.workspaceId);
        params.set('metadata[plan]', planKey);
        params.set('metadata[billingCycle]', billingCycle);
        params.set('metadata[paymentMethod]', paymentMethod);
        params.set('line_items[0][quantity]', '1');
        params.set('line_items[0][price_data][currency]', 'eur');
        params.set('line_items[0][price_data][unit_amount]', String(Math.round((amountTnd / 3.35) * 100)));
        params.set('line_items[0][price_data][recurring][interval]', billingCycle === 'annual' ? 'year' : 'month');
        params.set('line_items[0][price_data][product_data][name]', `${catalogItem.name} (${amountTnd} DT)`);

        const stripeRes = await fetch('https://api.stripe.com/v1/checkout/sessions', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${stripeKey}`,
            'Content-Type': 'application/x-www-form-urlencoded',
          },
          body: params.toString(),
        });

        const stripeJson = (await stripeRes.json()) as { url?: string; error?: { message?: string } };
        if (!stripeRes.ok || !stripeJson.url) {
          res.status(502).json({ error: stripeJson.error?.message || 'Erreur Stripe Checkout.' });
          return;
        }
        res.json({
          ok: true,
          mode: 'stripe',
          checkoutUrl: stripeJson.url,
          plan: planKey,
          billingCycle,
          quota: catalogItem.quota,
          currency: 'TND',
          amountTnd,
        });
        return;
      }

      if (body.workspaceId) {
        applyWorkspaceBillingPlan(body.workspaceId, planKey, billingCycle, catalogItem.quota, 'active');
      }

      res.json({
        ok: true,
        mode: 'sandbox',
        plan: planKey,
        billingCycle,
        paymentMethod,
        quota: catalogItem.quota,
        currency: 'TND',
        amountTnd,
        message: `Forfait ${catalogItem.name} activé (${amountTnd} DT · ${paymentLabels[paymentMethod]}) en mode Sandbox.`,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Erreur de facturation.';
      res.status(500).json({ error: message });
    }
  });

  // 7. Developer API Key Generation & Persistent Registration
  app.post('/api/keys/generate', (req: Request, res: Response) => {
    const body = req.body as { label?: string; workspaceId?: string };
    const label = typeof body.label === 'string' && body.label.trim() ? body.label.trim().slice(0, 60) : 'Production Key';
    const workspaceId = typeof body.workspaceId === 'string' && body.workspaceId.trim() ? body.workspaceId.trim() : 'default';

    const secretBytes = crypto.randomBytes(18).toString('hex');
    const apiKey = `syn_live_${secretBytes}`;
    const keyHash = hashApiKey(apiKey);
    const prefix = `${apiKey.slice(0, 14)}...`;
    const createdAt = new Date().toISOString();

    registerApiKey({ keyHash, workspaceId, label, createdAt });
    res.json({ apiKey, keyHash, prefix, label, workspaceId, createdAt });
  });

  app.post('/api/keys/register', (req: Request, res: Response) => {
    const body = req.body as { keys?: ApiKeyRecord[] };
    const keys = Array.isArray(body.keys) ? body.keys : [];
    const registered = registerApiKeysBulk(keys);
    res.json({ ok: true, registered });
  });

  app.post('/api/keys/revoke', (req: Request, res: Response) => {
    const body = req.body as { keyHash?: string };
    if (typeof body.keyHash === 'string') {
      revokeApiKey(body.keyHash);
    }
    res.json({ ok: true });
  });

  // 8. Public Developer REST API (/api/v1/agents/chat) with Rate Limiting, Quota & Workflow Execution
  app.post('/api/v1/agents/chat', async (req: Request, res: Response) => {
    const started = Date.now();
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (!token || !token.startsWith('syn_')) {
      res.status(401).json({ error: 'Clé API manquante ou format invalide (Bearer syn_live_...).' });
      return;
    }

    const tokenHash = hashApiKey(token);
    const rl = checkRateLimit(`v1:${tokenHash}`, 60, 60_000);
    applyRateLimitHeaders(res, rl);
    if (!rl.allowed) {
      res.status(429).json({
        error: `Rate limit dépassé (${rl.limit} req/min). Réessayez dans ${rl.resetAfterSec}s.`,
      });
      return;
    }

    const keyRecord = getApiKey(tokenHash);
    if (!keyRecord) {
      res.status(401).json({ error: 'Clé API révoquée ou inconnue.' });
      return;
    }

    try {
      const body = req.body as {
        agentId?: string;
        channel?: string;
        locale?: string;
        message?: string;
        ragContext?: string;
      };
      const message = typeof body.message === 'string' ? body.message.trim() : '';
      if (!message) {
        res.status(400).json({ error: 'Champ "message" requis.' });
        return;
      }

      const quotaCheck = consumeWorkspaceQuota(keyRecord.workspaceId, 1);
      if (!quotaCheck.allowed) {
        res.status(429).json({
          error: `Quota mensuel dépassé (${quotaCheck.used}/${quotaCheck.quota}).`,
        });
        return;
      }

      const ai = getOptionalChatClient();
      const agents = getWorkspaceAgents(keyRecord.workspaceId);
      const agent = agents.find((a) => a.id === body.agentId) || agents[0];
      const chunks = getWorkspaceChunks(keyRecord.workspaceId);

      const prepared = await prepareWorkflowExecution({
        ai,
        message,
        channel: body.channel || 'api',
        systemPrompt: `${agent?.systemPrompt || `Tu es l'agent API ${body.agentId || 'agt_default'} de l'espace ${keyRecord.workspaceId}.`}${
          body.ragContext ? `\nContexte documentaire fourni : ${body.ragContext}` : ''
        }`,
        ragChunks: chunks,
        flowNodes: agent?.flowNodes,
        flowEdges: agent?.flowEdges,
        assertSafeUrl: assertSafePublicUrl,
        locale: body.locale,
      });

      const result = await generateTextWithFallback(ai, prepared.contents, prepared.systemInstruction);
      const text = result.text;
      recordConfidenceAndApiMetric(prepared.confidencePct, false);

      res.json({
        id: `msg_${crypto.randomBytes(6).toString('hex')}`,
        workspaceId: keyRecord.workspaceId,
        agentId: agent?.id || body.agentId || 'agt_support_fr_ar',
        channel: body.channel || 'api',
        locale: body.locale === 'auto' || !body.locale ? detectLanguageCode(text) : body.locale,
        text,
        model: result.model,
        confidencePct: prepared.confidencePct,
        handoffTriggered: prepared.handoffTriggered,
        citations: prepared.citations,
        executionTrace: prepared.executionTrace,
        quota: quotaCheck,
        latencyMs: Date.now() - started,
      });
    } catch (err) {
      const message = extractReadableError(err, 'Erreur API agent.');
      const status = isTransientUpstreamError(err) || message.includes('GEMINI_API_KEY') ? 503 : 500;
      res.status(status).json({ error: message });
    }
  });

  // 9. Omnichannel Outbound HMAC Tester
  app.post('/api/webhooks/test/:channel', async (req: Request, res: Response) => {
    try {
      const channel = String(req.params.channel || 'whatsapp').toLowerCase();
      if (!['whatsapp', 'slack', 'messenger', 'telegram', 'web'].includes(channel)) {
        res.status(400).json({ error: 'Canal non supporté.' });
        return;
      }

      const body = req.body as {
        webhookUrl?: string;
        signingSecret?: string;
        sampleMessage?: string;
      };

      const secret =
        (typeof body.signingSecret === 'string' && body.signingSecret.trim()) ||
        process.env.WEBHOOK_SIGNING_SECRET?.trim() ||
        'syn_whsec_demo_2026';

      const eventPayload = {
        event: 'message.received',
        channel,
        timestamp: new Date().toISOString(),
        messageId: `evt_${crypto.randomBytes(6).toString('hex')}`,
        sender: { id: 'usr_9842', locale: 'fr' },
        text: body.sampleMessage || `Test webhook HMAC sur le canal ${channel}`,
      };

      const rawBody = JSON.stringify(eventPayload);
      const signature = `sha256=${crypto.createHmac('sha256', secret).update(rawBody).digest('hex')}`;
      const expectedCheck = `sha256=${crypto.createHmac('sha256', secret).update(rawBody).digest('hex')}`;
      const verified = crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expectedCheck));

      let remoteStatus: { delivered: boolean; statusCode?: number; detail: string } = {
        delivered: false,
        detail: 'Signature générée et vérifiée localement (aucune URL distante fournie).',
      };

      const webhookUrl = typeof body.webhookUrl === 'string' ? body.webhookUrl.trim() : '';
      if (webhookUrl) {
        const safeUrl = await assertSafePublicUrl(webhookUrl);
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 5000);
        try {
          const hookRes = await fetch(safeUrl.toString(), {
            method: 'POST',
            signal: controller.signal,
            headers: {
              'Content-Type': 'application/json',
              'X-Synapse-Signature-256': signature,
              'X-Synapse-Channel': channel,
            },
            body: rawBody,
          });
          remoteStatus = {
            delivered: hookRes.ok,
            statusCode: hookRes.status,
            detail: hookRes.ok
              ? `Webhook délivré avec succès (HTTP ${hookRes.status}).`
              : `Le serveur distant a répondu HTTP ${hookRes.status}.`,
          };
        } catch (fetchErr) {
          remoteStatus = {
            delivered: false,
            detail: fetchErr instanceof Error ? fetchErr.message : 'Échec de connexion au endpoint webhook.',
          };
        } finally {
          clearTimeout(timer);
        }
      }

      res.json({
        channel,
        verified,
        signatureHeader: 'X-Synapse-Signature-256',
        signature,
        payload: eventPayload,
        remoteStatus,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Erreur de test webhook.';
      res.status(400).json({ error: message });
    }
  });

  // 10. Real Inbound Channel Webhooks (WhatsApp Cloud, Telegram Bot, Slack Events) + Inbox Event Feed
  app.get('/api/webhooks/inbound/whatsapp', (req: Request, res: Response) => {
    const mode = String(req.query['hub.mode'] || '');
    const token = String(req.query['hub.verify_token'] || '');
    const challenge = String(req.query['hub.challenge'] || '');
    const expectedToken = process.env.WHATSAPP_VERIFY_TOKEN?.trim();

    if (mode === 'subscribe' && challenge && (!expectedToken || token === expectedToken)) {
      res.status(200).send(challenge);
      return;
    }
    res.status(403).json({ error: 'Vérification WhatsApp Webhook refusée.' });
  });

  app.post('/api/webhooks/inbound/whatsapp', async (req: Request, res: Response) => {
    const rl = checkRateLimit(`inb_wa:${getClientIp(req)}`, 120, 60_000);
    applyRateLimitHeaders(res, rl);
    if (!rl.allowed) {
      res.status(429).json({ error: 'Trop de requêtes webhook.' });
      return;
    }

    try {
      const appSecret = process.env.WHATSAPP_APP_SECRET?.trim();
      const sigHeader = String(req.headers['x-hub-signature-256'] || '');
      const rawBody = (req as Request & { rawBody?: Buffer }).rawBody;
      if (appSecret && rawBody) {
        const expected = `sha256=${crypto.createHmac('sha256', appSecret).update(rawBody).digest('hex')}`;
        if (!sigHeader || sigHeader.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(sigHeader), Buffer.from(expected))) {
          res.status(401).json({ error: 'Signature Meta X-Hub-Signature-256 invalide.' });
          return;
        }
      }

      const body = req.body as {
        workspaceId?: string;
        from?: string;
        name?: string;
        text?: string;
        entry?: Array<{
          changes?: Array<{
            value?: {
              contacts?: Array<{ profile?: { name?: string }; wa_id?: string }>;
              messages?: Array<{ from?: string; text?: { body?: string }; type?: string }>;
            };
          }>;
        }>;
      };

      const metaMsg = body.entry?.[0]?.changes?.[0]?.value?.messages?.[0];
      const metaContact = body.entry?.[0]?.changes?.[0]?.value?.contacts?.[0];
      const messageText = (metaMsg?.text?.body || body.text || '').trim();
      const senderName = (metaContact?.profile?.name || body.name || metaMsg?.from || body.from || 'Client WhatsApp').slice(0, 120);
      const workspaceId = (body.workspaceId || findDefaultWorkspaceId() || '').trim();

      if (!messageText) {
        res.json({ ok: true, ignored: true });
        return;
      }

      const started = Date.now();
      const ai = getOptionalChatClient();
      const agents = workspaceId ? getWorkspaceAgents(workspaceId) : [];
      const agent = agents[0];
      const chunks = workspaceId ? getWorkspaceChunks(workspaceId) : [];

      consumeWorkspaceQuota(workspaceId, 1);
      const prepared = await prepareWorkflowExecution({
        ai,
        message: messageText,
        channel: 'WhatsApp Business',
        systemPrompt: agent?.systemPrompt,
        ragChunks: chunks,
        flowNodes: agent?.flowNodes,
        flowEdges: agent?.flowEdges,
        assertSafeUrl: assertSafePublicUrl,
      });
      const result = await generateTextWithFallback(ai, prepared.contents, prepared.systemInstruction);
      const latencyMs = Date.now() - started;
      recordConfidenceAndApiMetric(prepared.confidencePct, true);

      // Optional live reply via Meta Cloud API when token is configured
      const waToken = process.env.WHATSAPP_ACCESS_TOKEN?.trim();
      const waPhoneId = process.env.WHATSAPP_PHONE_NUMBER_ID?.trim();
      const recipientPhone = metaMsg?.from || body.from;
      let outboundDispatched = false;
      if (waToken && waPhoneId && recipientPhone) {
        const waRes = await fetch(`https://graph.facebook.com/v21.0/${waPhoneId}/messages`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${waToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            messaging_product: 'whatsapp',
            to: recipientPhone,
            text: { body: result.text.slice(0, 4096) },
          }),
        });
        outboundDispatched = waRes.ok;
      }

      const event = {
        id: `inb_wa_${crypto.randomBytes(5).toString('hex')}`,
        workspaceId,
        agentId: agent?.id || 'agt_support_fr_ar',
        channel: 'whatsapp' as const,
        visitorName: senderName,
        userMessage: messageText,
        botReply: result.text,
        language: detectLanguageCode(result.text),
        latencyMs,
        handoffTriggered: prepared.handoffTriggered,
        confidencePct: prepared.confidencePct,
        createdAt: new Date().toISOString(),
      };
      if (workspaceId) pushInboundEvent(event);

      res.json({ ok: true, outboundDispatched, event });
    } catch (err) {
      res.status(500).json({ error: extractReadableError(err, 'Erreur webhook WhatsApp.') });
    }
  });

  app.post('/api/webhooks/inbound/telegram', async (req: Request, res: Response) => {
    const rl = checkRateLimit(`inb_tg:${getClientIp(req)}`, 120, 60_000);
    applyRateLimitHeaders(res, rl);
    if (!rl.allowed) {
      res.status(429).json({ error: 'Trop de requêtes webhook.' });
      return;
    }

    try {
      const tgSecret = process.env.TELEGRAM_WEBHOOK_SECRET?.trim();
      const headerSecret = String(req.headers['x-telegram-bot-api-secret-token'] || '');
      if (tgSecret && headerSecret !== tgSecret) {
        res.status(401).json({ error: 'Jeton Telegram invalide.' });
        return;
      }

      const body = req.body as {
        workspaceId?: string;
        text?: string;
        name?: string;
        message?: {
          chat?: { id?: number | string };
          from?: { first_name?: string; username?: string };
          text?: string;
        };
      };

      const messageText = (body.message?.text || body.text || '').trim();
      const senderName = (
        body.message?.from?.first_name ||
        body.message?.from?.username ||
        body.name ||
        'Client Telegram'
      ).slice(0, 120);
      const workspaceId = (body.workspaceId || findDefaultWorkspaceId() || '').trim();

      if (!messageText) {
        res.json({ ok: true, ignored: true });
        return;
      }

      const started = Date.now();
      const ai = getOptionalChatClient();
      const agents = workspaceId ? getWorkspaceAgents(workspaceId) : [];
      const agent = agents[0];
      const chunks = workspaceId ? getWorkspaceChunks(workspaceId) : [];

      consumeWorkspaceQuota(workspaceId, 1);
      const prepared = await prepareWorkflowExecution({
        ai,
        message: messageText,
        channel: 'Telegram Bot',
        systemPrompt: agent?.systemPrompt,
        ragChunks: chunks,
        flowNodes: agent?.flowNodes,
        flowEdges: agent?.flowEdges,
        assertSafeUrl: assertSafePublicUrl,
      });
      const result = await generateTextWithFallback(ai, prepared.contents, prepared.systemInstruction);
      const latencyMs = Date.now() - started;
      recordConfidenceAndApiMetric(prepared.confidencePct, true);

      const tgToken = process.env.TELEGRAM_BOT_TOKEN?.trim();
      const chatId = body.message?.chat?.id;
      let outboundDispatched = false;
      if (tgToken && chatId) {
        const tgRes = await fetch(`https://api.telegram.org/bot${tgToken}/sendMessage`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ chat_id: chatId, text: result.text.slice(0, 4096) }),
        });
        outboundDispatched = tgRes.ok;
      }

      const event = {
        id: `inb_tg_${crypto.randomBytes(5).toString('hex')}`,
        workspaceId,
        agentId: agent?.id || 'agt_support_fr_ar',
        channel: 'telegram' as const,
        visitorName: senderName,
        userMessage: messageText,
        botReply: result.text,
        language: detectLanguageCode(result.text),
        latencyMs,
        handoffTriggered: prepared.handoffTriggered,
        confidencePct: prepared.confidencePct,
        createdAt: new Date().toISOString(),
      };
      if (workspaceId) pushInboundEvent(event);

      res.json({ ok: true, outboundDispatched, event });
    } catch (err) {
      res.status(500).json({ error: extractReadableError(err, 'Erreur webhook Telegram.') });
    }
  });

  app.post('/api/webhooks/inbound/slack', async (req: Request, res: Response) => {
    const rl = checkRateLimit(`inb_slk:${getClientIp(req)}`, 120, 60_000);
    applyRateLimitHeaders(res, rl);
    if (!rl.allowed) {
      res.status(429).json({ error: 'Trop de requêtes webhook.' });
      return;
    }

    try {
      const body = req.body as {
        type?: string;
        challenge?: string;
        workspaceId?: string;
        text?: string;
        name?: string;
        event?: { text?: string; user?: string; bot_id?: string };
      };

      if (body.type === 'url_verification' && body.challenge) {
        res.json({ challenge: body.challenge });
        return;
      }

      const slackSecret = process.env.SLACK_SIGNING_SECRET?.trim();
      const slackSig = String(req.headers['x-slack-signature'] || '');
      const slackTs = String(req.headers['x-slack-request-timestamp'] || '');
      const rawBody = (req as Request & { rawBody?: Buffer }).rawBody;

      if (slackSecret && rawBody) {
        const ageSec = Math.abs(Math.floor(Date.now() / 1000) - Number(slackTs));
        if (!slackTs || !Number.isFinite(ageSec) || ageSec > 300) {
          res.status(401).json({ error: 'Horodatage Slack expiré.' });
          return;
        }
        const expected = `v0=${crypto
          .createHmac('sha256', slackSecret)
          .update(`v0:${slackTs}:${rawBody.toString('utf8')}`)
          .digest('hex')}`;
        if (!slackSig || slackSig.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(slackSig), Buffer.from(expected))) {
          res.status(401).json({ error: 'Signature Slack invalide.' });
          return;
        }
      }

      if (body.event?.bot_id) {
        res.json({ ok: true, ignored: true });
        return;
      }

      const messageText = (body.event?.text || body.text || '').trim();
      const senderName = (body.name || body.event?.user || 'Membre Slack').slice(0, 120);
      const workspaceId = (body.workspaceId || findDefaultWorkspaceId() || '').trim();

      if (!messageText) {
        res.json({ ok: true, ignored: true });
        return;
      }

      const started = Date.now();
      const ai = getOptionalChatClient();
      const agents = workspaceId ? getWorkspaceAgents(workspaceId) : [];
      const agent = agents[0];
      const chunks = workspaceId ? getWorkspaceChunks(workspaceId) : [];

      consumeWorkspaceQuota(workspaceId, 1);
      const prepared = await prepareWorkflowExecution({
        ai,
        message: messageText,
        channel: 'Slack Events',
        systemPrompt: agent?.systemPrompt,
        ragChunks: chunks,
        flowNodes: agent?.flowNodes,
        flowEdges: agent?.flowEdges,
        assertSafeUrl: assertSafePublicUrl,
      });
      const result = await generateTextWithFallback(ai, prepared.contents, prepared.systemInstruction);
      const latencyMs = Date.now() - started;
      recordConfidenceAndApiMetric(prepared.confidencePct, true);

      const event = {
        id: `inb_slk_${crypto.randomBytes(5).toString('hex')}`,
        workspaceId,
        agentId: agent?.id || 'agt_support_fr_ar',
        channel: 'slack' as const,
        visitorName: senderName,
        userMessage: messageText,
        botReply: result.text,
        language: detectLanguageCode(result.text),
        latencyMs,
        handoffTriggered: prepared.handoffTriggered,
        confidencePct: prepared.confidencePct,
        createdAt: new Date().toISOString(),
      };
      if (workspaceId) pushInboundEvent(event);

      res.json({ ok: true, event });
    } catch (err) {
      res.status(500).json({ error: extractReadableError(err, 'Erreur webhook Slack.') });
    }
  });

  app.get('/api/webhooks/inbound/events', (req: Request, res: Response) => {
    const workspaceId = String(req.query.workspaceId || '');
    if (!workspaceId) {
      res.json({ events: [] });
      return;
    }
    res.json({ events: getInboundEvents(workspaceId) });
  });

  app.post('/api/webhooks/inbound/ack', (req: Request, res: Response) => {
    const body = req.body as { workspaceId?: string; ids?: string[] };
    if (body.workspaceId && Array.isArray(body.ids)) {
      ackInboundEvents(body.workspaceId, body.ids);
    }
    res.json({ ok: true });
  });

  return app;
}
