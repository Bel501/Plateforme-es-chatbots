import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import type { ChunkSnapshot, FlowEdgeSnapshot, FlowNodeSnapshot } from './state.ts';

export interface RagCitation {
  docTitle: string;
  text: string;
  score: number;
}

export interface FlowTraceStep {
  nodeId: string;
  kind: FlowNodeSnapshot['kind'];
  label: string;
  status: 'executed' | 'skipped' | 'handoff';
  detail: string;
  durationMs: number;
}

export interface PreparedWorkflow {
  systemInstruction: string;
  contents: Array<{ role: 'user' | 'model'; parts: Array<{ text: string }> }>;
  citations: RagCitation[];
  confidencePct: number;
  handoffTriggered: boolean;
  executionTrace: FlowTraceStep[];
  detectedLanguage: 'FR' | 'AR' | 'EN';
  detectedIntent: string;
}

export function detectLanguageCode(text: string): 'AR' | 'FR' | 'EN' {
  if (/[\u0600-\u06FF]/.test(text)) return 'AR';
  if (
    /[àâäéèêëîïôöùûüÿçœæ]|(\b(bonjour|bonsoir|merci|tarif|comment|aide|commande|livraison|vous|nous|avec|pour|statut)\b)/i.test(
      text
    )
  ) {
    return 'FR';
  }
  return 'EN';
}

export function cosineSimilarity(a: number[], b: number[]): number {
  if (!a.length || !b.length || a.length !== b.length) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom === 0 ? 0 : dot / denom;
}

function classifyIntentHeuristic(message: string): { intent: string; wantsHuman: boolean } {
  const lower = message.toLowerCase();
  const wantsHuman =
    /\b(humain|conseiller|agent humain|opérateur|parler à quelqu|escalade|urgent|réclamation|human|representative|support agent|موظف|بشري|مستشار)\b/i.test(
      lower
    );

  if (/\b(commande|colis|livraison|suivi|retour|tracking|order|delivery|شحنة|طلب|توصيل)\b/i.test(lower)) {
    return { intent: 'suivi_commande', wantsHuman };
  }
  if (/\b(prix|tarif|facture|paiement|abonnement|plan|stripe|euro|price|billing|سعر|فاتورة)\b/i.test(lower)) {
    return { intent: 'facturation', wantsHuman };
  }
  if (/\b(api|sdk|webhook|bug|erreur|intégration|whatsapp|slack|code|oauth|token)\b/i.test(lower)) {
    return { intent: 'support_technique', wantsHuman };
  }
  if (wantsHuman) {
    return { intent: 'demande_conseiller', wantsHuman: true };
  }
  return { intent: 'information_generale', wantsHuman };
}

export async function scoreRagChunks(
  ai: GoogleGenAI | null,
  queryText: string,
  chunks: ChunkSnapshot[],
  topK = 4
): Promise<RagCitation[]> {
  if (!chunks.length) return [];

  let queryVec: number[] = [];
  const hasEmbeddings = chunks.some((c) => Array.isArray(c.embedding) && c.embedding.length > 0);
  if (hasEmbeddings && ai) {
    try {
      const embedRes = await ai.models.embedContent({
        model: 'gemini-embedding-2',
        contents: [queryText],
        config: { outputDimensionality: 768 },
      });
      queryVec = embedRes.embeddings?.[0]?.values || [];
    } catch {
      queryVec = [];
    }
  }

  const queryTerms = queryText
    .toLowerCase()
    .split(/[\s,.;:!?'"()]+/)
    .filter((w) => w.length > 2);

  return chunks
    .map((chunk) => {
      const vecScore =
        queryVec.length > 0 && Array.isArray(chunk.embedding) && chunk.embedding.length > 0
          ? cosineSimilarity(queryVec, chunk.embedding)
          : 0.48;
      const lowerText = chunk.text.toLowerCase();
      const keywordHits = queryTerms.reduce(
        (acc, term) => (lowerText.includes(term) ? acc + 0.08 : acc),
        0
      );
      const combined = Math.min(0.99, Math.max(0.25, vecScore + keywordHits));
      return {
        docTitle: chunk.docTitle || 'Document',
        text: chunk.text,
        score: Number(combined.toFixed(3)),
      };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, topK);
}

function parseThreshold(configText: string, fallback = 0.72): number {
  const m = configText.match(/(0\.\d{1,2}|\d{2}\s*%)/);
  if (!m) return fallback;
  const raw = m[1].trim();
  if (raw.endsWith('%')) {
    return Math.min(0.99, Math.max(0.1, Number.parseFloat(raw) / 100));
  }
  const num = Number.parseFloat(raw);
  return Number.isFinite(num) ? Math.min(0.99, Math.max(0.1, num)) : fallback;
}

export async function prepareWorkflowExecution(params: {
  ai: GoogleGenAI | null;
  message: string;
  history?: Array<{ role: 'user' | 'model'; text: string }>;
  channel?: string;
  systemPrompt?: string;
  ragChunks?: Array<{ docTitle?: string; text: string; score?: number; embedding?: number[] }>;
  flowNodes?: FlowNodeSnapshot[];
  flowEdges?: FlowEdgeSnapshot[];
  assertSafeUrl?: (rawUrl: string) => Promise<URL>;
  locale?: string;
}): Promise<PreparedWorkflow> {
  const { ai, message, assertSafeUrl } = params;
  const channel = params.channel || 'Web Widget';
  const detectedLanguage = detectLanguageCode(message);
  const { intent, wantsHuman } = classifyIntentHeuristic(message);
  const trace: FlowTraceStep[] = [];

  const nodes = Array.isArray(params.flowNodes) ? params.flowNodes : [];
  const edges = Array.isArray(params.flowEdges) ? params.flowEdges : [];

  let citations: RagCitation[] = [];
  let maxScore = 0.86;
  let handoffTriggered = wantsHuman;
  const webhookOutputs: string[] = [];

  // Normalize provided chunks (either pre-scored from client or full snapshots from server store)
  const rawChunks = Array.isArray(params.ragChunks) ? params.ragChunks : [];

  const runRagStep = async () => {
    const t0 = Date.now();
    if (rawChunks.length === 0) {
      return { executed: true, count: 0, topScore: 0.84, ms: Date.now() - t0 };
    }
    const alreadyScored = rawChunks.every((c) => typeof c.score === 'number');
    if (alreadyScored) {
      citations = rawChunks
        .slice(0, 4)
        .map((c) => ({
          docTitle: c.docTitle || 'Document',
          text: c.text,
          score: Number((c.score ?? 0.78).toFixed(3)),
        }))
        .sort((a, b) => b.score - a.score);
    } else {
      citations = await scoreRagChunks(
        ai,
        message,
        rawChunks.map((c) => ({
          docTitle: c.docTitle || 'Document',
          text: c.text,
          embedding: Array.isArray(c.embedding) ? c.embedding : [],
        })),
        4
      );
    }
    const topScore = citations[0]?.score ?? 0.65;
    maxScore = topScore;
    return { executed: true, count: citations.length, topScore, ms: Date.now() - t0 };
  };

  if (nodes.length > 0) {
    // Real graph traversal from trigger nodes (BFS)
    const nodeMap = new Map(nodes.map((n) => [n.id, n]));
    const triggerNodes = nodes.filter((n) => n.kind === 'trigger');
    const queue: FlowNodeSnapshot[] = triggerNodes.length > 0 ? [...triggerNodes] : [nodes[0]];
    const visited = new Set<string>();
    let ragRan = false;

    while (queue.length > 0 && visited.size < 25) {
      const node = queue.shift()!;
      if (visited.has(node.id)) continue;
      visited.add(node.id);

      const stepStart = Date.now();
      let status: FlowTraceStep['status'] = 'executed';
      let detail = node.configText;

      if (node.kind === 'trigger') {
        detail = `Canal ${channel} · Langue détectée : ${detectedLanguage}`;
      } else if (node.kind === 'intent') {
        detail = `Intention classifiée : ${intent}${wantsHuman ? ' (escalade détectée)' : ''}`;
      } else if (node.kind === 'rag') {
        const res = await runRagStep();
        ragRan = true;
        detail =
          res.count > 0
            ? `${res.count} source(s) retrouvée(s) · Meilleur score ${(res.topScore * 100).toFixed(0)}%`
            : 'Aucun document RAG indexé — réponse via base système';
      } else if (node.kind === 'webhook') {
        const urlMatch = node.configText.match(/https?:\/\/[^\s]+/i);
        if (urlMatch && assertSafeUrl && !urlMatch[0].includes('votre-erp.com')) {
          try {
            const safeUrl = await assertSafeUrl(urlMatch[0]);
            const ctrl = new AbortController();
            const timer = setTimeout(() => ctrl.abort(), 3500);
            try {
              const hookRes = await fetch(safeUrl.toString(), {
                method: 'POST',
                signal: ctrl.signal,
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ event: 'flow.webhook', intent, channel, message }),
              });
              const txt = (await hookRes.text()).slice(0, 600);
              if (hookRes.ok && txt) {
                webhookOutputs.push(txt);
                detail = `POST ${safeUrl.hostname} -> HTTP ${hookRes.status}`;
              } else {
                detail = `Webhook ${safeUrl.hostname} -> HTTP ${hookRes.status}`;
              }
            } finally {
              clearTimeout(timer);
            }
          } catch (err) {
            detail = `Webhook ignoré (${err instanceof Error ? err.message : 'inaccessible'})`;
          }
        } else {
          status = 'skipped';
          detail = 'Webhook modèle (ajoutez une URL HTTPS réelle pour appel CRM/ERP)';
        }
      } else if (node.kind === 'condition') {
        if (!ragRan && rawChunks.length > 0) {
          await runRagStep();
          ragRan = true;
        }
        const threshold = parseThreshold(node.configText, 0.72);
        const lowConfidence = citations.length > 0 && maxScore < threshold;
        handoffTriggered = wantsHuman || lowConfidence;
        detail = handoffTriggered
          ? `Branche Escalade activée (score ${(maxScore * 100).toFixed(0)}% < ${(threshold * 100).toFixed(0)}% ou demande humaine)`
          : `Branche IA validée (confiance ${(maxScore * 100).toFixed(0)}% >= ${(threshold * 100).toFixed(0)}%)`;
      } else if (node.kind === 'handoff') {
        if (!handoffTriggered) {
          status = 'skipped';
          detail = 'Non déclenché (confiance suffisante)';
        } else {
          status = 'handoff';
          detail = 'Escalade vers la boîte unifiée avec résumé de conversation';
        }
      } else if (node.kind === 'response') {
        if (handoffTriggered && visited.size > 1 && nodes.some((n) => n.kind === 'handoff')) {
          detail = 'Réponse de transition avant transfert conseiller';
        } else {
          detail = `Génération Gemini sourcée (${citations.length} citation(s))`;
        }
      }

      trace.push({
        nodeId: node.id,
        kind: node.kind,
        label: node.label,
        status,
        detail,
        durationMs: Math.max(1, Date.now() - stepStart),
      });

      // Follow outgoing edges (respecting condition branch when labeled)
      const outgoing = edges.filter((e) => e.from === node.id);
      for (const edge of outgoing) {
        const target = nodeMap.get(edge.to);
        if (!target) continue;
        if (node.kind === 'condition') {
          const edgeLabel = (edge.label || '').toLowerCase();
          const isHandoffTarget =
            target.kind === 'handoff' ||
            edgeLabel.includes('escal') ||
            edgeLabel.includes('non') ||
            edgeLabel.includes('handoff');
          if (handoffTriggered && !isHandoffTarget && outgoing.length > 1) continue;
          if (!handoffTriggered && isHandoffTarget && outgoing.length > 1) continue;
        }
        if (!visited.has(target.id)) {
          queue.push(target);
        }
      }
    }

    if (!ragRan && rawChunks.length > 0) {
      await runRagStep();
    }
  } else if (rawChunks.length > 0) {
    await runRagStep();
  }

  const ragContext =
    citations.length > 0
      ? `\n\nBase de connaissances vérifiée (cite les éléments pertinents sans inventer):\n${citations
          .map(
            (c, idx) =>
              `[Source ${idx + 1}: ${c.docTitle} (${Math.round(c.score * 100)}%)] ${c.text}`
          )
          .join('\n')}`
      : '';

  const webhookContext =
    webhookOutputs.length > 0
      ? `\n\nDonnées temps réel retournées par l'API/CRM :\n${webhookOutputs.join('\n')}`
      : '';

  const handoffContext = handoffTriggered
    ? `\n\nINSTRUCTION IMPORTANTE : L'utilisateur a besoin d'un agent humain ou la confiance documentaire est insuffisante. Réponds poliment avec les éléments disponibles et confirme explicitement le transfert immédiat vers un conseiller humain dans la boîte unifiée.`
    : '';

  const baseSystem =
    typeof params.systemPrompt === 'string' && params.systemPrompt.trim()
      ? params.systemPrompt.trim()
      : `Tu es l'assistant IA officiel de TuniFlow, une plateforme SaaS tunisienne hybride no-code et API pour créer des chatbots multilingues (Français, Arabe standard, Derja tunisienne, Anglais).
Canal actuel : ${channel}.
Règles :
- Réponds toujours dans la langue de l'utilisateur (français, arabe, derja ou anglais).
- Sois précis, concis (3-5 phrases max), professionnel et orienté solution.
- Mentionne les capacités clés si pertinent : constructeur visuel drag-and-drop, RAG vectoriel (PDF/URL/Notion), widget web 1-ligne, intégrations WhatsApp Business / Slack / Messenger / Telegram avec webhooks HMAC-SHA256, API REST & SDK TypeScript/Python, hébergement sécurisé conforme RGPD (AES-256).
- Plans tarifaires (en Dinars Tunisiens) : Essai gratuit 14 jours sans carte (5 000 messages), Starter 19 DT/mois (15 DT/mois en annuel), Pro 49 DT/mois (39 DT/mois en annuel), Enterprise 149 DT/mois (119 DT/mois en annuel, SSO SAML, RBAC). Paiement simple en Tunisie : D17, Flouci, e-Dinar, carte CIB ou virement bancaire local.`;

  const history = Array.isArray(params.history) ? params.history.slice(-8) : [];
  const contents = [
    ...history
      .filter((h) => h && typeof h.text === 'string' && (h.role === 'user' || h.role === 'model'))
      .map((h) => ({
        role: h.role,
        parts: [{ text: h.text.slice(0, 2000) }],
      })),
    {
      role: 'user' as const,
      parts: [{ text: message }],
    },
  ];

  const confidencePct =
    citations.length > 0 ? Math.min(99, Math.max(35, Math.round(maxScore * 100))) : handoffTriggered ? 68 : 91;

  return {
    systemInstruction: `${baseSystem}${ragContext}${webhookContext}${handoffContext}`,
    contents,
    citations,
    confidencePct,
    handoffTriggered,
    executionTrace: trace,
    detectedLanguage,
    detectedIntent: intent,
  };
}

function raceTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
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

let cachedGroqModels: { keyHash: string; models: string[]; expiresAt: number } | null = null;

export async function resolveGroqModels(groqKey: string): Promise<string[]> {
  const keySig = groqKey.slice(-8);
  if (cachedGroqModels && cachedGroqModels.keyHash === keySig && Date.now() < cachedGroqModels.expiresAt) {
    return cachedGroqModels.models;
  }
  const fallback = ['llama-3.3-70b-versatile', 'llama-3.1-8b-instant', 'openai/gpt-oss-20b'];
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 3000);
    const res = await fetch('https://api.groq.com/openai/v1/models', {
      signal: ctrl.signal,
      headers: { Authorization: `Bearer ${groqKey}` },
    });
    clearTimeout(timer);
    if (!res.ok) return fallback;
    const data = (await res.json()) as {
      data?: Array<{ id?: string; active?: boolean }>;
    };
    const allIds = (data.data || [])
      .filter((m) => m.id && m.active !== false)
      .map((m) => m.id as string)
      .filter((id) => !/(whisper|tts|orpheus|guard|safeguard|embed|vision-preview)/i.test(id));
    if (allIds.length === 0) return fallback;

    const preference = [
      'llama-3.3-70b-versatile',
      'llama-3.1-8b-instant',
      'meta-llama/llama-4-scout-17b-16e-instruct',
      'openai/gpt-oss-20b',
      'openai/gpt-oss-120b',
      'qwen/qwen3-32b',
    ];
    const sorted = [
      ...preference.filter((p) => allIds.includes(p)),
      ...allIds.filter((id) => !preference.includes(id)),
    ].slice(0, 4);
    cachedGroqModels = { keyHash: keySig, models: sorted, expiresAt: Date.now() + 10 * 60_000 };
    return sorted;
  } catch {
    return fallback;
  }
}

async function* streamGroqFallback(
  contents: Array<{ role: 'user' | 'model'; parts: Array<{ text: string }> }>,
  systemInstruction: string
): AsyncGenerator<{ delta: string; model: string }> {
  const groqKey = process.env.GROQ_API_KEY?.trim();
  if (!groqKey) return;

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
    let emitted = false;
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 9000);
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
          stream: true,
          temperature: 0.4,
          max_tokens: 700,
        }),
      });
      clearTimeout(timer);

      if (!res.ok || !res.body) {
        const errBody = await res.text().catch(() => '');
        throw new Error(errBody || `Groq HTTP ${res.status}`);
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';
        for (const rawLine of lines) {
          const line = rawLine.trim();
          if (!line.startsWith('data:')) continue;
          const dataStr = line.slice(5).trim();
          if (dataStr === '[DONE]') break;
          try {
            const parsed = JSON.parse(dataStr) as {
              choices?: Array<{ delta?: { content?: string } }>;
            };
            const delta = parsed.choices?.[0]?.delta?.content;
            if (delta) {
              emitted = true;
              yield { delta, model: `groq/${groqModel}` };
            }
          } catch {
            // Ignore partial JSON frame
          }
        }
      }
      if (emitted) return;
    } catch (err) {
      lastErr = err;
      if (emitted) throw err;
    }
  }

  if (lastErr) throw lastErr;
}

export async function* streamGeminiWithFallback(
  ai: GoogleGenAI | null,
  contents: Array<{ role: 'user' | 'model'; parts: Array<{ text: string }> }>,
  systemInstruction: string,
  isTransientErr: (err: unknown) => boolean
): AsyncGenerator<{ delta: string; model: string }> {
  const hasGroq = Boolean(process.env.GROQ_API_KEY?.trim());
  const models: Array<{ model: 'gemini-3.1-flash-lite' | 'gemini-4-hydrogen'; thinkingLevel: ThinkingLevel; timeoutMs: number }> = hasGroq
    ? [{ model: 'gemini-3.1-flash-lite', thinkingLevel: ThinkingLevel.MINIMAL, timeoutMs: 4500 }]
    : [
        { model: 'gemini-3.1-flash-lite', thinkingLevel: ThinkingLevel.MINIMAL, timeoutMs: 6500 },
        { model: 'gemini-4-hydrogen', thinkingLevel: ThinkingLevel.LOW, timeoutMs: 7500 },
      ];

  let lastErr: unknown = null;

  if (ai) {
    for (const cfg of models) {
      let emitted = false;
      try {
        const stream = await raceTimeout(
          ai.models.generateContentStream({
            model: cfg.model,
            contents,
            config: {
              systemInstruction,
              thinkingConfig: { thinkingLevel: cfg.thinkingLevel },
            },
          }),
          cfg.timeoutMs
        );

        const iterator = stream[Symbol.asyncIterator]();
        while (true) {
          const nextPromise = iterator.next();
          const step = emitted
            ? await nextPromise
            : await raceTimeout(nextPromise, cfg.timeoutMs);
          if (step.done) break;
          const text = step.value?.text;
          if (text) {
            emitted = true;
            yield { delta: text, model: cfg.model };
          }
        }
        if (emitted) return;
      } catch (err) {
        lastErr = err;
        if (emitted) throw err;
        if (!isTransientErr(err) && !hasGroq) {
          throw err;
        }
      }
    }
  }

  if (hasGroq) {
    let emittedGroq = false;
    for await (const chunk of streamGroqFallback(contents, systemInstruction)) {
      emittedGroq = true;
      yield chunk;
    }
    if (emittedGroq) return;
  }

  throw lastErr || new Error('TIMEOUT_503 high demand');
}
