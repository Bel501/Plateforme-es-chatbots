export type PlanTier = 'starter' | 'pro' | 'enterprise';
export type BillingCycle = 'monthly' | 'annual';
export type WorkspaceRole = 'owner' | 'admin' | 'editor' | 'viewer';
export type ChannelKey = 'web' | 'whatsapp' | 'slack' | 'messenger' | 'telegram';
export type ConversationStatus = 'bot_active' | 'human_handoff' | 'resolved';

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  defaultWorkspaceId: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Workspace {
  id: string;
  ownerId: string;
  name: string;
  plan: PlanTier;
  billingCycle: BillingCycle;
  billingStatus: 'trial' | 'active' | 'past_due';
  ssoEnabled: boolean;
  ssoDomain: string;
  messageQuota: number;
  messagesUsed: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface WorkspaceMember {
  id: string;
  uid: string;
  workspaceOwnerId: string;
  email: string;
  displayName: string;
  role: WorkspaceRole;
  status: 'active' | 'invited';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type FlowNodeKind =
  | 'trigger'
  | 'intent'
  | 'rag'
  | 'condition'
  | 'webhook'
  | 'handoff'
  | 'response';

export interface FlowNode {
  id: string;
  kind: FlowNodeKind;
  label: string;
  subtitle: string;
  x: number;
  y: number;
  configText: string;
}

export interface FlowEdge {
  id: string;
  from: string;
  to: string;
  label?: string;
}

export interface Agent {
  id: string;
  ownerId: string;
  name: string;
  description: string;
  systemPrompt: string;
  defaultLanguage: 'auto' | 'fr' | 'ar' | 'en';
  channels: string[];
  flowNodes: FlowNode[];
  flowEdges: FlowEdge[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface KnowledgeDoc {
  id: string;
  ownerId: string;
  agentId: string;
  title: string;
  sourceType: 'text' | 'pdf_text' | 'url' | 'notion';
  sourceRef: string;
  contentPreview: string;
  chunkCount: number;
  status: 'indexed' | 'processing';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface KnowledgeChunk {
  id: string;
  docId: string;
  docTitle?: string;
  ownerId: string;
  text: string;
  embedding: number[];
  createdAt?: unknown;
}

export interface Conversation {
  id: string;
  ownerId: string;
  agentId: string;
  channel: ChannelKey;
  visitorName: string;
  status: ConversationStatus;
  lastMessage: string;
  messageCount: number;
  csatScore: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ConversationMessage {
  id: string;
  ownerId: string;
  sender: 'user' | 'bot' | 'agent';
  text: string;
  language: string;
  latencyMs: number;
  createdAt?: unknown;
}

export interface ApiKeyMeta {
  id: string;
  ownerId: string;
  name: string;
  prefix: string;
  keyHash: string;
  createdAt?: unknown;
}

export interface ChannelConfig {
  id: string;
  ownerId: string;
  channel: ChannelKey;
  enabled: boolean;
  webhookUrl: string;
  hmacPrefix: string;
  verified: boolean;
  updatedAt?: unknown;
}

export interface AuditLogEntry {
  id: string;
  ownerId: string;
  actorEmail: string;
  action: string;
  target: string;
  details: string;
  createdAt?: unknown;
}

export interface RagCitation {
  docTitle: string;
  text: string;
  score: number;
}

export interface FlowTraceStep {
  nodeId: string;
  kind: FlowNodeKind;
  label: string;
  status: 'executed' | 'skipped' | 'handoff';
  detail: string;
  durationMs: number;
}

export interface WidgetConfig {
  workspaceId: string;
  agentId: string;
  title: string;
  primaryColor: string;
  logoUrl: string;
  welcomeMessage: string;
  locale: 'auto' | 'fr' | 'ar' | 'en';
}

