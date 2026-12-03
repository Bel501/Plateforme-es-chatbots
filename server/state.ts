import fs from 'node:fs';
import path from 'node:path';
import type { Response } from 'express';

export interface ApiKeyRecord {
  keyHash: string;
  workspaceId: string;
  label: string;
  createdAt: string;
}

export interface WorkspaceRuntimeState {
  workspaceId: string;
  ownerId: string;
  plan: 'starter' | 'pro' | 'enterprise';
  billingCycle: 'monthly' | 'annual';
  billingStatus: 'trial' | 'active' | 'past_due';
  messageQuota: number;
  messagesUsed: number;
  updatedAt: string;
}

export interface FlowNodeSnapshot {
  id: string;
  kind: 'trigger' | 'intent' | 'rag' | 'condition' | 'webhook' | 'handoff' | 'response';
  label: string;
  subtitle: string;
  x: number;
  y: number;
  configText: string;
}

export interface FlowEdgeSnapshot {
  id: string;
  from: string;
  to: string;
  label?: string;
}

export interface AgentSnapshot {
  id: string;
  name: string;
  systemPrompt: string;
  defaultLanguage: 'auto' | 'fr' | 'ar' | 'en';
  channels: string[];
  flowNodes: FlowNodeSnapshot[];
  flowEdges: FlowEdgeSnapshot[];
}

export interface ChunkSnapshot {
  docTitle: string;
  text: string;
  embedding: number[];
}

export interface WidgetConfigSnapshot {
  workspaceId: string;
  agentId: string;
  title: string;
  primaryColor: string;
  logoUrl: string;
  welcomeMessage: string;
  locale: 'auto' | 'fr' | 'ar' | 'en';
  updatedAt: string;
}

export interface InboundConversationEvent {
  id: string;
  workspaceId: string;
  agentId: string;
  channel: 'web' | 'whatsapp' | 'slack' | 'messenger' | 'telegram';
  visitorName: string;
  userMessage: string;
  botReply: string;
  language: string;
  latencyMs: number;
  handoffTriggered: boolean;
  confidencePct: number;
  createdAt: string;
}

export interface SecurityMetricsSnapshot {
  totalApiCalls: number;
  rateLimitBlocks: number;
  totalWebhookEvents: number;
  confidenceSum: number;
  confidenceSamples: number;
}

interface PersistedState {
  apiKeys: Record<string, ApiKeyRecord>;
  workspaces: Record<string, WorkspaceRuntimeState>;
  agents: Record<string, AgentSnapshot[]>;
  knowledgeChunks: Record<string, ChunkSnapshot[]>;
  widgets: Record<string, WidgetConfigSnapshot>;
  inboundEvents: InboundConversationEvent[];
  securityMetrics: SecurityMetricsSnapshot;
}

const IS_SERVERLESS = Boolean(
  process.env.NETLIFY || process.env.AWS_LAMBDA_FUNCTION_NAME || process.env.LAMBDA_TASK_ROOT
);
const STATE_FILE = IS_SERVERLESS
  ? '/tmp/.synapseflow-state.json'
  : path.resolve(process.cwd(), '.synapseflow-state.json');

const defaultState = (): PersistedState => ({
  apiKeys: {},
  workspaces: {},
  agents: {},
  knowledgeChunks: {},
  widgets: {},
  inboundEvents: [],
  securityMetrics: {
    totalApiCalls: 0,
    rateLimitBlocks: 0,
    totalWebhookEvents: 0,
    confidenceSum: 0,
    confidenceSamples: 0,
  },
});

let state: PersistedState = loadState();

function loadState(): PersistedState {
  try {
    if (fs.existsSync(STATE_FILE)) {
      const raw = fs.readFileSync(STATE_FILE, 'utf8');
      const parsed = JSON.parse(raw) as Partial<PersistedState>;
      const base = defaultState();
      return {
        apiKeys: parsed.apiKeys || base.apiKeys,
        workspaces: parsed.workspaces || base.workspaces,
        agents: parsed.agents || base.agents,
        knowledgeChunks: parsed.knowledgeChunks || base.knowledgeChunks,
        widgets: parsed.widgets || base.widgets,
        inboundEvents: Array.isArray(parsed.inboundEvents) ? parsed.inboundEvents.slice(-100) : [],
        securityMetrics: parsed.securityMetrics || base.securityMetrics,
      };
    }
  } catch {
    // Fallback cleanly to empty state
  }
  return defaultState();
}

function saveState(): void {
  try {
    const tmp = `${STATE_FILE}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(state), 'utf8');
    fs.renameSync(tmp, STATE_FILE);
  } catch {
    // Non-fatal in read-only edge cases
  }
}

// --- Sliding Window Rate Limiter ---
const rateBuckets = new Map<string, number[]>();

export interface RateLimitResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  resetAfterSec: number;
}

export function checkRateLimit(
  bucketKey: string,
  maxRequests = 60,
  windowMs = 60_000
): RateLimitResult {
  const now = Date.now();
  const cutoff = now - windowMs;
  const timestamps = (rateBuckets.get(bucketKey) || []).filter((ts) => ts > cutoff);

  if (timestamps.length >= maxRequests) {
    const oldest = timestamps[0] || now;
    const resetAfterSec = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
    state.securityMetrics.rateLimitBlocks += 1;
    saveState();
    return { allowed: false, limit: maxRequests, remaining: 0, resetAfterSec };
  }

  timestamps.push(now);
  rateBuckets.set(bucketKey, timestamps);
  return {
    allowed: true,
    limit: maxRequests,
    remaining: Math.max(0, maxRequests - timestamps.length),
    resetAfterSec: Math.ceil(windowMs / 1000),
  };
}

export function applyRateLimitHeaders(res: Response, rl: RateLimitResult): void {
  res.setHeader('X-RateLimit-Limit', String(rl.limit));
  res.setHeader('X-RateLimit-Remaining', String(rl.remaining));
  res.setHeader('X-RateLimit-Reset', String(rl.resetAfterSec));
}

// --- API Keys Persistence ---
export function registerApiKey(record: ApiKeyRecord): void {
  state.apiKeys[record.keyHash] = record;
  saveState();
}

export function registerApiKeysBulk(records: ApiKeyRecord[]): number {
  for (const r of records) {
    if (r && typeof r.keyHash === 'string' && r.keyHash.length === 64) {
      state.apiKeys[r.keyHash] = r;
    }
  }
  saveState();
  return Object.keys(state.apiKeys).length;
}

export function revokeApiKey(keyHash: string): void {
  delete state.apiKeys[keyHash];
  saveState();
}

export function getApiKey(keyHash: string): ApiKeyRecord | undefined {
  return state.apiKeys[keyHash];
}

export function getApiKeyCount(): number {
  return Object.keys(state.apiKeys).length;
}

// --- Workspace Runtime Sync & Quota Enforcement ---
export function syncWorkspaceRuntime(payload: {
  workspaceId: string;
  ownerId?: string;
  plan?: 'starter' | 'pro' | 'enterprise';
  billingCycle?: 'monthly' | 'annual';
  billingStatus?: 'trial' | 'active' | 'past_due';
  messageQuota?: number;
  messagesUsed?: number;
  agents?: AgentSnapshot[];
  chunks?: ChunkSnapshot[];
}): WorkspaceRuntimeState {
  const existing = state.workspaces[payload.workspaceId];
  const next: WorkspaceRuntimeState = {
    workspaceId: payload.workspaceId,
    ownerId: payload.ownerId || existing?.ownerId || '',
    plan: payload.plan || existing?.plan || 'pro',
    billingCycle: payload.billingCycle || existing?.billingCycle || 'annual',
    billingStatus: payload.billingStatus || existing?.billingStatus || 'trial',
    messageQuota:
      typeof payload.messageQuota === 'number' ? payload.messageQuota : existing?.messageQuota ?? 100000,
    messagesUsed:
      typeof payload.messagesUsed === 'number'
        ? Math.max(payload.messagesUsed, existing?.messagesUsed ?? 0)
        : existing?.messagesUsed ?? 0,
    updatedAt: new Date().toISOString(),
  };

  state.workspaces[payload.workspaceId] = next;
  if (Array.isArray(payload.agents)) {
    state.agents[payload.workspaceId] = payload.agents;
  }
  if (Array.isArray(payload.chunks)) {
    state.knowledgeChunks[payload.workspaceId] = payload.chunks.slice(0, 200);
  }
  saveState();
  return next;
}

export function applyWorkspaceBillingPlan(
  workspaceId: string,
  plan: 'starter' | 'pro' | 'enterprise',
  billingCycle: 'monthly' | 'annual',
  quota: number,
  status: 'active' | 'trial' | 'past_due' = 'active'
): WorkspaceRuntimeState {
  const existing = state.workspaces[workspaceId];
  const next: WorkspaceRuntimeState = {
    workspaceId,
    ownerId: existing?.ownerId || '',
    plan,
    billingCycle,
    billingStatus: status,
    messageQuota: quota,
    messagesUsed: existing?.messagesUsed ?? 0,
    updatedAt: new Date().toISOString(),
  };
  state.workspaces[workspaceId] = next;
  saveState();
  return next;
}

export function getWorkspaceRuntime(workspaceId: string): WorkspaceRuntimeState | undefined {
  return state.workspaces[workspaceId];
}

export function findDefaultWorkspaceId(): string | undefined {
  const ids = Object.keys(state.workspaces);
  return ids[0];
}

export function getWorkspaceAgents(workspaceId: string): AgentSnapshot[] {
  return state.agents[workspaceId] || [];
}

export function getWorkspaceChunks(workspaceId: string): ChunkSnapshot[] {
  return state.knowledgeChunks[workspaceId] || [];
}

export function consumeWorkspaceQuota(
  workspaceId?: string,
  units = 1
): { allowed: boolean; used: number; quota: number } {
  if (!workspaceId) {
    return { allowed: true, used: 0, quota: 100000 };
  }
  const ws = state.workspaces[workspaceId];
  if (!ws) {
    return { allowed: true, used: 0, quota: 100000 };
  }
  if (ws.messagesUsed + units > ws.messageQuota) {
    return { allowed: false, used: ws.messagesUsed, quota: ws.messageQuota };
  }
  ws.messagesUsed += units;
  ws.updatedAt = new Date().toISOString();
  saveState();
  return { allowed: true, used: ws.messagesUsed, quota: ws.messageQuota };
}

export function recordConfidenceAndApiMetric(confidencePct?: number, isWebhook = false): void {
  state.securityMetrics.totalApiCalls += 1;
  if (isWebhook) {
    state.securityMetrics.totalWebhookEvents += 1;
  }
  if (typeof confidencePct === 'number' && !Number.isNaN(confidencePct)) {
    state.securityMetrics.confidenceSum += confidencePct;
    state.securityMetrics.confidenceSamples += 1;
  }
  saveState();
}

export function getSecurityMetrics(): SecurityMetricsSnapshot & { avgConfidencePct: number } {
  const m = state.securityMetrics;
  const avgConfidencePct =
    m.confidenceSamples > 0 ? Math.round(m.confidenceSum / m.confidenceSamples) : 92;
  return { ...m, avgConfidencePct };
}

// --- Widget Config Persistence ---
export function saveWidgetConfig(cfg: Omit<WidgetConfigSnapshot, 'updatedAt'>): WidgetConfigSnapshot {
  const saved: WidgetConfigSnapshot = {
    ...cfg,
    updatedAt: new Date().toISOString(),
  };
  state.widgets[cfg.agentId] = saved;
  saveState();
  return saved;
}

export function getWidgetConfig(agentId: string): WidgetConfigSnapshot | undefined {
  return state.widgets[agentId];
}

// --- Inbound Omnichannel Events Queue ---
export function pushInboundEvent(event: InboundConversationEvent): void {
  state.inboundEvents.push(event);
  if (state.inboundEvents.length > 100) {
    state.inboundEvents = state.inboundEvents.slice(-100);
  }
  saveState();
}

export function getInboundEvents(workspaceId: string): InboundConversationEvent[] {
  return state.inboundEvents.filter((e) => e.workspaceId === workspaceId);
}

export function ackInboundEvents(workspaceId: string, ids: string[]): void {
  const idSet = new Set(ids);
  state.inboundEvents = state.inboundEvents.filter(
    (e) => !(e.workspaceId === workspaceId && idSet.has(e.id))
  );
  saveState();
}
