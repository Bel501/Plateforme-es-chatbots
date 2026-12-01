import { useState, type ChangeEvent, type FormEvent } from 'react';
import { BookOpen, FileUp, Globe, Loader2, Search, Trash2 } from 'lucide-react';
import { deleteDoc, doc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import { recordAuditLog } from '../../lib/audit';
import type { Agent, KnowledgeChunk, KnowledgeDoc, WorkspaceRole } from '../../types/saas';

interface KnowledgeBaseViewProps {
  workspaceId: string;
  ownerId: string;
  actorEmail: string;
  agents: Agent[];
  docs: KnowledgeDoc[];
  chunks: KnowledgeChunk[];
  role: WorkspaceRole;
}

export default function KnowledgeBaseView({
  workspaceId,
  ownerId,
  actorEmail,
  agents,
  docs,
  chunks,
  role,
}: KnowledgeBaseViewProps) {
  const canEdit = role === 'owner' || role === 'admin' || role === 'editor';
  const [sourceType, setSourceType] = useState<'text' | 'url' | 'notion' | 'pdf_text'>('text');
  const [title, setTitle] = useState('');
  const [urlInput, setUrlInput] = useState('');
  const [contentInput, setContentInput] = useState('');
  const [pdfBase64, setPdfBase64] = useState('');
  const [pdfFileInfo, setPdfFileInfo] = useState<{ name: string; sizeKb: number } | null>(null);
  const [ingesting, setIngesting] = useState(false);
  const [ingestError, setIngestError] = useState('');
  const [ingestSuccess, setIngestSuccess] = useState('');

  // Semantic search tester
  const [queryText, setQueryText] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchResults, setSearchResults] = useState<
    Array<{ docTitle: string; text: string; score: number }>
  >([]);
  const [searchError, setSearchError] = useState('');

  const handleFileUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIngestError('');
    setIngestSuccess('');
    setTitle(file.name.replace(/\.[^.]+$/, ''));
    if (file.name.toLowerCase().endsWith('.pdf')) {
      setSourceType('pdf_text');
      if (file.size > 5 * 1024 * 1024) {
        setPdfBase64('');
        setPdfFileInfo(null);
        setIngestError('Le fichier PDF dépasse 5 Mo. Réduisez sa taille ou collez ses sections clés.');
        return;
      }
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
        reader.onerror = () => reject(new Error('Impossible de lire le fichier PDF.'));
        reader.readAsDataURL(file);
      });
      const base64 = dataUrl.includes(',') ? dataUrl.split(',')[1] || '' : dataUrl;
      setPdfBase64(base64);
      setPdfFileInfo({ name: file.name, sizeKb: Math.max(1, Math.round(file.size / 1024)) });
      setContentInput('');
    } else {
      setSourceType('text');
      setPdfBase64('');
      setPdfFileInfo(null);
      const text = await file.text();
      setContentInput(text.slice(0, 15000));
    }
  };

  const handleIngest = async (e: FormEvent) => {
    e.preventDefault();
    if (!canEdit || ingesting) return;
    setIngestError('');
    setIngestSuccess('');

    if (!title.trim()) {
      setIngestError('Veuillez donner un titre à cette source.');
      return;
    }

    setIngesting(true);
    try {
      const apiSourceType = sourceType === 'pdf_text' ? 'pdf' : sourceType;
      const res = await fetch('/api/rag/ingest', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: title.trim(),
          sourceType: apiSourceType,
          content: contentInput.trim(),
          url: urlInput.trim(),
          pdfBase64: sourceType === 'pdf_text' ? pdfBase64 : undefined,
        }),
      });
      const data = (await res.json()) as {
        error?: string;
        chunks?: Array<{ index: number; text: string; embedding: number[] }>;
        chunksCount?: number;
      };

      if (!res.ok || !data.chunks) {
        setIngestError(data.error || 'Échec de vectorisation RAG.');
        return;
      }

      const docId = `kb_${Date.now().toString(36)}`;
      const ts = serverTimestamp();
      const batch = writeBatch(db);
      const docRef = doc(db, 'workspaces', workspaceId, 'knowledgeDocs', docId);
      const preview = (data.chunks[0]?.text || contentInput || urlInput).slice(0, 320);

      batch.set(docRef, {
        ownerId,
        agentId: agents[0]?.id || 'agt_support_fr_ar',
        title: title.trim().slice(0, 200),
        sourceType,
        sourceRef:
          sourceType === 'url'
            ? urlInput.trim().slice(0, 500)
            : pdfFileInfo
              ? pdfFileInfo.name.slice(0, 200)
              : 'Studio Import',
        contentPreview: preview,
        chunkCount: data.chunks.length,
        status: 'indexed',
        createdAt: ts,
        updatedAt: ts,
      });

      for (const ch of data.chunks) {
        const chunkRef = doc(
          db,
          'workspaces',
          workspaceId,
          'knowledgeDocs',
          docId,
          'chunks',
          `chk_${ch.index}`
        );
        batch.set(chunkRef, {
          ownerId,
          text: ch.text.slice(0, 2000),
          embedding: ch.embedding.slice(0, 3072),
          createdAt: ts,
        });
      }

      try {
        await batch.commit();
        void recordAuditLog({
          workspaceId,
          ownerId,
          actorEmail,
          action: 'rag.ingested',
          target: title.trim(),
          details: `${data.chunks.length} vecteur(s) indexé(s) (${sourceType})`,
        });
      } catch (fsErr) {
        handleFirestoreError(fsErr, OperationType.WRITE, `workspaces/${workspaceId}/knowledgeDocs/${docId}`);
      }

      setIngestSuccess(`Source indexée avec ${data.chunks.length} vecteur(s) gemini-embedding-2.`);
      setTitle('');
      setContentInput('');
      setUrlInput('');
      setPdfBase64('');
      setPdfFileInfo(null);
    } catch {
      setIngestError('Erreur réseau lors de l’indexation.');
    } finally {
      setIngesting(false);
    }
  };

  const handleDeleteDoc = async (docId: string) => {
    if (!canEdit) return;
    const path = `workspaces/${workspaceId}/knowledgeDocs/${docId}`;
    const targetTitle = docs.find((d) => d.id === docId)?.title || docId;
    try {
      await deleteDoc(doc(db, 'workspaces', workspaceId, 'knowledgeDocs', docId));
      void recordAuditLog({
        workspaceId,
        ownerId,
        actorEmail,
        action: 'rag.deleted',
        target: targetTitle,
        details: `Source RAG supprimée (${docId})`,
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, path);
    }
  };

  const handleSemanticSearch = async (e: FormEvent) => {
    e.preventDefault();
    const clean = queryText.trim();
    if (!clean || searching) return;
    setSearching(true);
    setSearchError('');
    try {
      const res = await fetch('/api/rag/query', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: clean,
          topK: 4,
          chunks: chunks.map((c) => ({
            id: c.id,
            docId: c.docId,
            docTitle: docs.find((d) => d.id === c.docId)?.title || c.docTitle || 'Document',
            text: c.text,
            embedding: c.embedding,
          })),
        }),
      });
      const data = (await res.json()) as {
        matches?: Array<{ docTitle: string; text: string; score: number }>;
        error?: string;
      };
      if (!res.ok) {
        setSearchError(data.error || 'Échec de recherche vectorielle.');
      } else {
        setSearchResults(data.matches || []);
      }
    } catch {
      setSearchError('Impossible de joindre le moteur RAG.');
    } finally {
      setSearching(false);
    }
  };

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      {/* Left: Ingestion Pipeline */}
      <div className="glass-card rounded-2xl p-6 lg:col-span-5">
        <div className="flex items-center gap-2">
          <BookOpen className="h-5 w-5 text-cyan-600 dark:text-cyan-400" />
          <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
            Importer &amp; Vectoriser (RAG)
          </h3>
        </div>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          Les documents sont découpés et encodés avec <span className="font-mono">gemini-embedding-2</span>.
        </p>

        <div className="mt-4 flex flex-wrap gap-1.5">
          {(
            [
              { id: 'text', label: 'Texte / MD' },
              { id: 'pdf_text', label: 'Fichier PDF / TXT' },
              { id: 'url', label: 'URL Web' },
              { id: 'notion', label: 'Notion / FAQ' },
            ] as const
          ).map((mode) => (
            <button
              key={mode.id}
              type="button"
              onClick={() => {
                setSourceType(mode.id);
                setIngestError('');
                if (mode.id !== 'pdf_text') {
                  setPdfBase64('');
                  setPdfFileInfo(null);
                }
              }}
              className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                sourceType === mode.id
                  ? 'bg-violet-600 text-white'
                  : 'border border-slate-300 text-slate-600 dark:border-white/15 dark:text-slate-300'
              }`}
            >
              {mode.label}
            </button>
          ))}
        </div>

        <form onSubmit={handleIngest} className="mt-4 space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Titre de la source *
            </label>
            <input
              type="text"
              required
              disabled={!canEdit}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ex: Conditions de livraison 2026"
              className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-xs text-slate-900 dark:border-white/15 dark:bg-slate-950 dark:text-white"
            />
          </div>

          {sourceType === 'pdf_text' && (
            <div className="space-y-2">
              <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-cyan-500/50 bg-cyan-500/5 px-4 py-4 text-xs font-semibold text-cyan-700 hover:bg-cyan-500/10 dark:text-cyan-300">
                <FileUp className="h-4 w-4" />
                <span>Charger un fichier .txt, .md ou .pdf (≤ 5 Mo)</span>
                <input
                  type="file"
                  accept=".txt,.md,.csv,.pdf,.json"
                  onChange={handleFileUpload}
                  className="hidden"
                />
              </label>
              {pdfFileInfo && (
                <div className="flex items-center justify-between rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                  <span className="truncate">
                    PDF prêt pour extraction IA : {pdfFileInfo.name} ({pdfFileInfo.sizeKb} Ko)
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setPdfBase64('');
                      setPdfFileInfo(null);
                    }}
                    className="ml-2 font-semibold underline hover:no-underline"
                  >
                    Retirer
                  </button>
                </div>
              )}
            </div>
          )}

          {sourceType === 'url' ? (
            <div>
              <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
                <Globe className="h-3.5 w-3.5" />
                <span>URL publique (HTTP/HTTPS)</span>
              </label>
              <input
                type="url"
                required
                disabled={!canEdit}
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                placeholder="https://example.com/documentation"
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-xs text-slate-900 dark:border-white/15 dark:bg-slate-950 dark:text-white"
              />
              <p className="mt-1.5 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                Pages web et PDF publics (≤ 5 Mo). Si un site bloque les requêtes automatisées, téléchargez le PDF et importez-le via « Fichier PDF / TXT ».
              </p>
            </div>
          ) : (
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                {pdfFileInfo ? 'Notes ou texte complémentaire (optionnel)' : 'Contenu documentaire *'}
              </label>
              <textarea
                rows={pdfFileInfo ? 3 : 6}
                required={!pdfFileInfo}
                disabled={!canEdit}
                value={contentInput}
                onChange={(e) => setContentInput(e.target.value)}
                placeholder={
                  pdfFileInfo
                    ? 'Optionnel : ajoutez des précisions en plus du contenu extrait automatiquement du PDF…'
                    : 'Collez ici vos procédures, fiches produits, politiques SAV ou export Notion…'
                }
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-xs text-slate-900 dark:border-white/15 dark:bg-slate-950 dark:text-white"
              />
            </div>
          )}

          {ingestError && (
            <p className="text-xs font-medium text-rose-600 dark:text-rose-400">{ingestError}</p>
          )}
          {ingestSuccess && (
            <p className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
              {ingestSuccess}
            </p>
          )}

          <button
            type="submit"
            disabled={!canEdit || ingesting}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-cyan-500 py-3 text-xs font-semibold text-white disabled:opacity-50"
          >
            {ingesting && <Loader2 className="h-4 w-4 animate-spin" />}
            <span>{ingesting ? 'Vectorisation en cours…' : 'Indexer dans la base RAG'}</span>
          </button>
        </form>
      </div>

      {/* Right: Indexed Docs + Live Vector Search Tester */}
      <div className="space-y-6 lg:col-span-7">
        <div className="glass-card rounded-2xl p-6">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Sources indexées ({docs.length})
            </h3>
            <span className="font-mono text-xs text-slate-500 tabular-nums">
              {chunks.length} vecteur(s) en base
            </span>
          </div>

          <div className="mt-4 space-y-3">
            {docs.map((d) => (
              <div
                key={d.id}
                className="flex items-start justify-between gap-4 rounded-xl border border-slate-200 bg-white/80 p-4 dark:border-white/10 dark:bg-white/[0.03]"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="font-display text-sm font-bold text-slate-900 dark:text-white">
                      {d.title}
                    </span>
                    <span className="rounded-md bg-cyan-500/15 px-2 py-0.5 font-mono text-[10px] font-semibold text-cyan-700 dark:text-cyan-300">
                      {d.sourceType}
                    </span>
                    <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                      {d.chunkCount} chunk(s)
                    </span>
                  </div>
                  <p className="mt-1 line-clamp-2 text-xs text-slate-600 dark:text-slate-300">
                    {d.contentPreview}
                  </p>
                </div>

                {canEdit && (
                  <button
                    type="button"
                    onClick={() => handleDeleteDoc(d.id)}
                    aria-label="Supprimer le document"
                    className="rounded-lg p-2 text-slate-400 hover:bg-rose-500/10 hover:text-rose-500"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>

        <div className="glass-card rounded-2xl p-6">
          <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
            Tester la recherche sémantique (Similarité Cosinus)
          </h3>
          <form onSubmit={handleSemanticSearch} className="mt-3 flex gap-2">
            <input
              type="text"
              value={queryText}
              onChange={(e) => setQueryText(e.target.value)}
              placeholder="Posez une question pour vérifier les passages retrouvés…"
              className="flex-1 rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-xs text-slate-900 dark:border-white/15 dark:bg-slate-950 dark:text-white"
            />
            <button
              type="submit"
              disabled={searching}
              className="inline-flex items-center gap-1.5 rounded-xl bg-violet-600 px-4 py-2 text-xs font-semibold text-white"
            >
              <Search className="h-3.5 w-3.5" />
              <span>{searching ? 'Recherche…' : 'Tester RAG'}</span>
            </button>
          </form>

          {searchError && (
            <p className="mt-2 text-xs text-rose-600 dark:text-rose-400">{searchError}</p>
          )}

          {searchResults.length > 0 && (
            <div className="mt-4 space-y-2.5">
              {searchResults.map((hit, idx) => (
                <div
                  key={`${hit.docTitle}-${idx}`}
                  className="rounded-xl border border-cyan-500/25 bg-cyan-500/5 p-3.5 text-xs"
                >
                  <div className="flex items-center justify-between font-semibold text-cyan-700 dark:text-cyan-300">
                    <span>{hit.docTitle}</span>
                    <span className="font-mono tabular-nums">Score : {hit.score}</span>
                  </div>
                  <p className="mt-1.5 leading-relaxed text-slate-700 dark:text-slate-200">
                    {hit.text}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
