import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  onSnapshot,
  query,
  serverTimestamp,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from '../lib/firebase';
import type {
  FlowEdge,
  FlowNode,
  UserProfile,
  Workspace,
  WorkspaceMember,
  WorkspaceRole,
} from '../types/saas';

interface AuthContextValue {
  user: User | null;
  userProfile: UserProfile | null;
  workspaces: Workspace[];
  activeWorkspace: Workspace | null;
  members: WorkspaceMember[];
  currentRole: WorkspaceRole;
  loading: boolean;
  authError: string;
  signInWithGoogle: () => Promise<void>;
  signOutUser: () => Promise<void>;
  setActiveWorkspaceId: (id: string) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const STARTER_NODES: FlowNode[] = [
  {
    id: 'node_trigger',
    kind: 'trigger',
    label: 'Message entrant',
    subtitle: 'Web · WhatsApp · Slack',
    x: 40,
    y: 120,
    configText: 'Détection automatique de langue (FR / AR / EN)',
  },
  {
    id: 'node_intent',
    kind: 'intent',
    label: 'Analyse NLP',
    subtitle: 'Classification & ton',
    x: 280,
    y: 50,
    configText: 'Intents: suivi_commande, facturation, support_technique',
  },
  {
    id: 'node_rag',
    kind: 'rag',
    label: 'Recherche RAG',
    subtitle: 'Embeddings Gemini',
    x: 280,
    y: 220,
    configText: 'Top-4 chunks vectoriels (seuil >= 0.72)',
  },
  {
    id: 'node_condition',
    kind: 'condition',
    label: 'Confiance > 80% ?',
    subtitle: 'Routage intelligent',
    x: 530,
    y: 120,
    configText: 'Si confiance < 0.80 ou demande urgente -> Escalade humaine',
  },
  {
    id: 'node_response',
    kind: 'response',
    label: 'Réponse IA',
    subtitle: 'Sources citées',
    x: 780,
    y: 50,
    configText: 'Réponse streaming < 220 ms dans la langue du client',
  },
  {
    id: 'node_handoff',
    kind: 'handoff',
    label: 'Agent Humain',
    subtitle: 'Boîte unifiée + Slack',
    x: 780,
    y: 220,
    configText: 'Transférer avec résumé automatique de la conversation',
  },
];

const STARTER_EDGES: FlowEdge[] = [
  { id: 'e1', from: 'node_trigger', to: 'node_intent' },
  { id: 'e2', from: 'node_trigger', to: 'node_rag' },
  { id: 'e3', from: 'node_intent', to: 'node_condition' },
  { id: 'e4', from: 'node_rag', to: 'node_condition' },
  { id: 'e5', from: 'node_condition', to: 'node_response', label: 'Oui' },
  { id: 'e6', from: 'node_condition', to: 'node_handoff', label: 'Escalade' },
];

async function bootstrapUserWorkspace(firebaseUser: User): Promise<string> {
  const userPath = `users/${firebaseUser.uid}`;
  const userRef = doc(db, 'users', firebaseUser.uid);

  let userSnap;
  try {
    userSnap = await getDoc(userRef);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, userPath);
  }

  const wsId = userSnap.exists()
    ? (userSnap.data() as UserProfile).defaultWorkspaceId
    : `ws_${firebaseUser.uid.slice(0, 14)}`;

  const wsRef = doc(db, 'workspaces', wsId);
  let wsExists = false;
  if (userSnap.exists()) {
    try {
      const wsSnap = await getDoc(wsRef);
      wsExists = wsSnap.exists();
    } catch {
      wsExists = false;
    }
  }

  if (userSnap.exists() && wsExists) {
    return wsId;
  }

  const displayName = (
    firebaseUser.displayName ||
    firebaseUser.email?.split('@')[0] ||
    'Fondateur'
  ).slice(0, 120);
  const email = firebaseUser.email || `${firebaseUser.uid}@tuniflow.local`;
  const ts = serverTimestamp();

  // Batch 1: User profile + Workspace + Owner Member
  // Must commit before child documents so exists()/get() in firestore.rules see the workspace & owner role.
  const batch1 = writeBatch(db);

  if (!userSnap.exists()) {
    batch1.set(userRef, {
      uid: firebaseUser.uid,
      email,
      displayName,
      defaultWorkspaceId: wsId,
      createdAt: ts,
      updatedAt: ts,
    });
  }

  batch1.set(wsRef, {
    ownerId: firebaseUser.uid,
    name: `Studio ${displayName}`,
    plan: 'pro',
    billingCycle: 'annual',
    billingStatus: 'trial',
    ssoEnabled: false,
    ssoDomain: '',
    messageQuota: 100000,
    messagesUsed: 14820,
    createdAt: ts,
    updatedAt: ts,
  });

  const memberRef = doc(db, 'workspaces', wsId, 'members', firebaseUser.uid);
  batch1.set(memberRef, {
    uid: firebaseUser.uid,
    workspaceOwnerId: firebaseUser.uid,
    email,
    displayName,
    role: 'owner',
    status: 'active',
    createdAt: ts,
    updatedAt: ts,
  });

  try {
    await batch1.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `workspaces/${wsId}`);
  }

  // Batch 2: Starter AI Agent, Knowledge Doc + Chunk, Channels, Conversations + Messages
  const batch2 = writeBatch(db);
  const ts2 = serverTimestamp();

  const agentId = 'agt_support_fr_ar';
  const agentRef = doc(db, 'workspaces', wsId, 'agents', agentId);
  batch2.set(agentRef, {
    ownerId: firebaseUser.uid,
    name: 'Assistant Support & Ventes FR/AR',
    description: 'Agent omnicanal connecté à votre base documentaire RAG avec transfert humain.',
    systemPrompt:
      'Tu es l’assistant officiel de l’entreprise. Réponds avec courtoisie en français, arabe ou anglais selon la langue du client.',
    defaultLanguage: 'auto',
    channels: ['web', 'whatsapp', 'slack'],
    flowNodes: STARTER_NODES,
    flowEdges: STARTER_EDGES,
    createdAt: ts2,
    updatedAt: ts2,
  });

  const docRef = doc(db, 'workspaces', wsId, 'knowledgeDocs', 'kb_guide_rag');
  batch2.set(docRef, {
    ownerId: firebaseUser.uid,
    agentId,
    title: 'Guide Produit & Politique SAV 2026',
    sourceType: 'text',
    sourceRef: 'Manuel interne',
    contentPreview:
      'Délai de livraison standard 24-48h en Europe et Maghreb. Retours gratuits sous 30 jours. Support prioritaire WhatsApp & Slack.',
    chunkCount: 1,
    status: 'indexed',
    createdAt: ts2,
    updatedAt: ts2,
  });

  const chunkRef = doc(db, 'workspaces', wsId, 'knowledgeDocs', 'kb_guide_rag', 'chunks', 'chk_0');
  batch2.set(chunkRef, {
    ownerId: firebaseUser.uid,
    text: 'Politique SAV 2026 : Livraison express 24-48h en Tunisie et au Maghreb. Retours gratuits sous 30 jours via portail client. Plans Starter (19 DT/mois), Pro (49 DT/mois) et Enterprise (149 DT/mois) payables en Dinars Tunisiens par D17, Flouci, e-Dinar, carte CIB ou virement bancaire.',
    embedding: [],
    createdAt: ts2,
  });

  const starterChannels: Array<{ id: string; channel: string; enabled: boolean; verified: boolean }> = [
    { id: 'ch_web', channel: 'web', enabled: true, verified: true },
    { id: 'ch_whatsapp', channel: 'whatsapp', enabled: true, verified: true },
    { id: 'ch_slack', channel: 'slack', enabled: true, verified: false },
    { id: 'ch_messenger', channel: 'messenger', enabled: false, verified: false },
    { id: 'ch_telegram', channel: 'telegram', enabled: false, verified: false },
  ];
  for (const ch of starterChannels) {
    batch2.set(doc(db, 'workspaces', wsId, 'channels', ch.id), {
      ownerId: firebaseUser.uid,
      channel: ch.channel,
      enabled: ch.enabled,
      webhookUrl: '',
      hmacPrefix: 'whsec_syn_',
      verified: ch.verified,
      updatedAt: ts2,
    });
  }

  const conv1Ref = doc(db, 'workspaces', wsId, 'conversations', 'conv_whatsapp_01');
  batch2.set(conv1Ref, {
    ownerId: firebaseUser.uid,
    agentId,
    channel: 'whatsapp',
    visitorName: 'Amira Ben Salah',
    status: 'human_handoff',
    lastMessage: 'Je souhaite modifier l’adresse de livraison de la commande #4821.',
    messageCount: 2,
    csatScore: 5,
    createdAt: ts2,
    updatedAt: ts2,
  });
  batch2.set(doc(db, 'workspaces', wsId, 'conversations', 'conv_whatsapp_01', 'messages', 'msg_1'), {
    ownerId: firebaseUser.uid,
    sender: 'user',
    text: 'Bonjour ! Je souhaite modifier l’adresse de livraison de la commande #4821.',
    language: 'FR',
    latencyMs: 0,
    createdAt: ts2,
  });
  batch2.set(doc(db, 'workspaces', wsId, 'conversations', 'conv_whatsapp_01', 'messages', 'msg_2'), {
    ownerId: firebaseUser.uid,
    sender: 'bot',
    text: 'Votre demande concerne une modification de livraison en cours. Je transfère immédiatement le dossier #4821 à un conseiller humain.',
    language: 'FR',
    latencyMs: 168,
    createdAt: ts2,
  });

  const conv2Ref = doc(db, 'workspaces', wsId, 'conversations', 'conv_web_02');
  batch2.set(conv2Ref, {
    ownerId: firebaseUser.uid,
    agentId,
    channel: 'web',
    visitorName: 'Karim Mansouri',
    status: 'bot_active',
    lastMessage: 'ما هي اللغات المدعومة في واجهة البرمجة؟',
    messageCount: 2,
    csatScore: 5,
    createdAt: ts2,
    updatedAt: ts2,
  });
  batch2.set(doc(db, 'workspaces', wsId, 'conversations', 'conv_web_02', 'messages', 'msg_1'), {
    ownerId: firebaseUser.uid,
    sender: 'user',
    text: 'ما هي اللغات المدعومة في واجهة البرمجة؟',
    language: 'AR',
    latencyMs: 0,
    createdAt: ts2,
  });
  batch2.set(doc(db, 'workspaces', wsId, 'conversations', 'conv_web_02', 'messages', 'msg_2'), {
    ownerId: firebaseUser.uid,
    sender: 'bot',
    text: 'ندعم اللغة العربية الفصحى واللهجات المحلية والفرنسية والإنجليزية بشكل أصلي مع دعم كامل للكتابة من اليمين إلى اليسار (RTL).',
    language: 'AR',
    latencyMs: 184,
    createdAt: ts2,
  });

  try {
    await batch2.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `workspaces/${wsId}/starter_seed`);
  }

  return wsId;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [activeWorkspaceId, setActiveWorkspaceId] = useState<string>('');
  const [members, setMembers] = useState<WorkspaceMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState('');

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      setAuthError('');
      if (!firebaseUser) {
        setUserProfile(null);
        setWorkspaces([]);
        setActiveWorkspaceId('');
        setMembers([]);
        setLoading(false);
        return;
      }

      try {
        const defaultWsId = await bootstrapUserWorkspace(firebaseUser);
        setActiveWorkspaceId((prev) => prev || defaultWsId);
      } catch (err) {
        setAuthError(err instanceof Error ? err.message : 'Erreur d’initialisation du profil.');
      } finally {
        setLoading(false);
      }
    });

    return () => unsub();
  }, []);

  // Subscribe to user profile
  useEffect(() => {
    if (!user) return;
    const path = `users/${user.uid}`;
    const unsub = onSnapshot(
      doc(db, 'users', user.uid),
      (snap) => {
        if (snap.exists()) {
          setUserProfile(snap.data() as UserProfile);
        }
      },
      (err) => {
        handleFirestoreError(err, OperationType.GET, path);
      }
    );
    return () => unsub();
  }, [user]);

  // Subscribe to workspaces owned by the signed-in user
  useEffect(() => {
    if (!user) return;
    const q = query(collection(db, 'workspaces'), where('ownerId', '==', user.uid));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Workspace, 'id'>) }));
        setWorkspaces(list);
        if (list.length > 0) {
          setActiveWorkspaceId((prev) => (prev && list.some((w) => w.id === prev) ? prev : list[0].id));
        }
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'workspaces');
      }
    );
    return () => unsub();
  }, [user]);

  const activeWorkspace = workspaces.find((w) => w.id === activeWorkspaceId) || workspaces[0] || null;

  // Subscribe to members of active workspace
  useEffect(() => {
    if (!user || !activeWorkspace) {
      setMembers([]);
      return;
    }
    const path = `workspaces/${activeWorkspace.id}/members`;
    const q = query(collection(db, 'workspaces', activeWorkspace.id, 'members'), where('workspaceOwnerId', '==', activeWorkspace.ownerId));
    const unsub = onSnapshot(
      q,
      (snap) => {
        setMembers(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<WorkspaceMember, 'id'>) })));
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, path);
      }
    );
    return () => unsub();
  }, [user, activeWorkspace]);

  const currentMember = members.find((m) => m.uid === user?.uid);
  const currentRole: WorkspaceRole = currentMember?.role || (activeWorkspace?.ownerId === user?.uid ? 'owner' : 'viewer');

  const signInWithGoogle = async () => {
    setAuthError('');
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code || '')
          : '';
      if (code === 'auth/unauthorized-domain') {
        const host = typeof window !== 'undefined' ? window.location.hostname : 'ce domaine';
        setAuthError(
          `Domaine non autorisé (${host}). Ajoutez « ${host} » dans Firebase Console → Authentication → Settings → Domaines autorisés.`
        );
      } else if (code === 'auth/popup-blocked') {
        setAuthError('Fenêtre pop-up bloquée par le navigateur. Autorisez les pop-ups puis réessayez.');
      } else if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setAuthError('Connexion Google annulée avant la fin.');
      } else {
        const msg = err instanceof Error ? err.message : 'Connexion Google interrompue.';
        setAuthError(msg);
      }
    }
  };

  const signOutUser = async () => {
    await signOut(auth);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        userProfile,
        workspaces,
        activeWorkspace,
        members,
        currentRole,
        loading,
        authError,
        signInWithGoogle,
        signOutUser,
        setActiveWorkspaceId,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
