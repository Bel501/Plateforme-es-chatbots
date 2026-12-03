import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  BookOpen,
  Bot,
  Mic,
  MicOff,
  RotateCcw,
  Send,
  User,
  Volume2,
} from 'lucide-react';
import { PLATFORM_NAME } from '../../config/platform';
import { useLanguage } from '../../contexts/LanguageContext';
import type { RagCitation } from '../../types/saas';

interface ChatMessage {
  id: number;
  sender: 'bot' | 'user';
  text: string;
  meta?: string;
  confidencePct?: number;
  citations?: RagCitation[];
}

const CHANNELS = ['Web Widget', 'WhatsApp', 'Slack'] as const;
type Channel = (typeof CHANNELS)[number];

export default function InteractiveDemoSection() {
  const { lang, t } = useLanguage();
  const [channel, setChannel] = useState<Channel>('Web Widget');
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 1,
      sender: 'bot',
      text: t.demo.initialBotMessage,
      meta: t.demo.initialMeta,
      confidencePct: 96,
    },
  ]);
  const [input, setInput] = useState('');
  const [typing, setTyping] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [expandedCite, setExpandedCite] = useState<{ msgId: number; idx: number } | null>(null);
  const [recording, setRecording] = useState(false);
  const [speakingId, setSpeakingId] = useState<number | null>(null);

  const listRef = useRef<HTMLDivElement>(null);
  const mediaRecRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const lastQueryRef = useRef<string>('');

  useEffect(() => {
    setMessages((prev) => {
      if (prev.length === 1 && prev[0].id === 1) {
        return [
          {
            id: 1,
            sender: 'bot',
            text: t.demo.initialBotMessage,
            meta: t.demo.initialMeta,
            confidencePct: 96,
          },
        ];
      }
      return prev;
    });
  }, [lang, t.demo.initialBotMessage, t.demo.initialMeta]);

  useEffect(() => {
    if (listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [messages, typing]);

  const sendMessage = async (textToSend: string) => {
    const clean = textToSend.trim();
    if (!clean || typing) return;
    lastQueryRef.current = clean;

    const userMsg: ChatMessage = {
      id: Date.now(),
      sender: 'user',
      text: clean,
    };
    const nextHistory = messages
      .filter((m) => m.id !== 1)
      .slice(-6)
      .map((m) => ({
        role: m.sender === 'user' ? ('user' as const) : ('model' as const),
        text: m.text,
      }));

    const botId = Date.now() + 1;
    setMessages((prev) => [...prev, userMsg, { id: botId, sender: 'bot', text: '' }]);
    setInput('');
    setErrorMsg('');
    setTyping(true);

    try {
      let streamText = '';
      let streamError = '';

      try {
        const res = await fetch('/api/ai/chat/stream', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            message: clean,
            history: nextHistory,
            channel,
            locale: lang,
          }),
        });

        const ct = (res.headers.get('content-type') || '').toLowerCase();
        if (res.ok && res.body && ct.includes('text/event-stream')) {
          const reader = res.body.getReader();
          const decoder = new TextDecoder();
          let buffer = '';
          let metaInfo: {
            citations?: RagCitation[];
            confidencePct?: number;
            language?: string;
            latencyMs?: number;
          } = {};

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
                    citations?: RagCitation[];
                    confidencePct?: number;
                    language?: string;
                    latencyMs?: number;
                    error?: string;
                  };
                  if (currentEvent === 'meta') {
                    metaInfo = { ...metaInfo, ...payload };
                  } else if (currentEvent === 'token' && payload.delta) {
                    streamText += payload.delta;
                    setMessages((prev) =>
                      prev.map((m) => (m.id === botId ? { ...m, text: streamText } : m))
                    );
                  } else if (currentEvent === 'done') {
                    metaInfo = { ...metaInfo, ...payload };
                    setMessages((prev) =>
                      prev.map((m) =>
                        m.id === botId
                          ? {
                              ...m,
                              text: streamText || m.text,
                              citations: metaInfo.citations,
                              confidencePct: metaInfo.confidencePct,
                              meta: `${metaInfo.language || lang.toUpperCase()} · ${channel} · ${metaInfo.latencyMs ?? 180} ms`,
                            }
                          : m
                      )
                    );
                  } else if (currentEvent === 'error' && payload.error) {
                    streamError = payload.error;
                  }
                } catch {
                  // Ignore partial frame
                }
              }
            }
          }
        } else if (ct.includes('application/json')) {
          const errData = (await res.json().catch(() => ({}))) as { error?: string };
          if (errData.error) streamError = errData.error;
        }
      } catch {
        // Streaming interrupted — fall through to standard JSON endpoint
      }

      if (!streamText.trim() && streamError) {
        setErrorMsg(streamError);
        setMessages((prev) => prev.filter((m) => m.id !== botId));
        return;
      }

      if (!streamText.trim()) {
        const fallbackRes = await fetch('/api/ai/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            message: clean,
            history: nextHistory,
            channel,
            locale: lang,
          }),
        });
        const fallbackCt = (fallbackRes.headers.get('content-type') || '').toLowerCase();
        if (!fallbackCt.includes('application/json')) {
          setErrorMsg(
            streamError ||
              'Le backend IA (/api/ai/chat) n’est pas actif sur cet hébergement. Déployez le dépôt avec les fonctions Netlify et ajoutez GEMINI_API_KEY.'
          );
          setMessages((prev) => prev.filter((m) => m.id !== botId));
          return;
        }

        const fallbackData = (await fallbackRes.json().catch(() => ({}))) as {
          text?: string;
          language?: string;
          latencyMs?: number;
          citations?: RagCitation[];
          confidencePct?: number;
          error?: string;
        };
        if (fallbackRes.ok && fallbackData.text) {
          setErrorMsg('');
          setMessages((prev) =>
            prev.map((m) =>
              m.id === botId
                ? {
                    ...m,
                    text: fallbackData.text || '',
                    citations: fallbackData.citations,
                    confidencePct: fallbackData.confidencePct,
                    meta: `${fallbackData.language || lang.toUpperCase()} · ${channel} · ${fallbackData.latencyMs ?? 180} ms`,
                  }
                : m
            )
          );
        } else {
          setErrorMsg(
            fallbackData.error ||
              streamError ||
              `Le moteur IA a répondu avec l'erreur ${fallbackRes.status}.`
          );
          setMessages((prev) => prev.filter((m) => m.id !== botId));
        }
      }
    } catch {
      setErrorMsg('Impossible de joindre le serveur IA.');
      setMessages((prev) => prev.filter((m) => m.id !== botId));
    } finally {
      setTyping(false);
    }
  };

  const handleToggleVoiceInput = async () => {
    if (recording && mediaRecRef.current) {
      mediaRecRef.current.stop();
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setErrorMsg('Le microphone n’est pas disponible sur ce navigateur.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      audioChunksRef.current = [];
      const recorder = new MediaRecorder(stream);
      mediaRecRef.current = recorder;
      setRecording(true);
      setErrorMsg('');

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
      };
      recorder.onstop = async () => {
        setRecording(false);
        stream.getTracks().forEach((tr) => tr.stop());
        const blob = new Blob(audioChunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        const reader = new FileReader();
        reader.onload = async () => {
          const dataUrl = typeof reader.result === 'string' ? reader.result : '';
          const audioBase64 = dataUrl.includes(',') ? dataUrl.split(',')[1] || '' : dataUrl;
          try {
            const res = await fetch('/api/audio/transcribe', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ audioBase64, mimeType: blob.type || 'audio/webm' }),
            });
            const data = (await res.json()) as { text?: string; error?: string };
            if (res.ok && data.text) {
              void sendMessage(data.text);
            } else {
              setErrorMsg(data.error || 'Transcription vocale impossible.');
            }
          } catch {
            setErrorMsg('Erreur réseau lors de la transcription.');
          }
        };
        reader.readAsDataURL(blob);
      };
      recorder.start();
    } catch {
      setRecording(false);
      setErrorMsg('Autorisation microphone refusée.');
    }
  };

  const handlePlayTts = async (msg: ChatMessage) => {
    if (!msg.text || speakingId === msg.id) return;
    setSpeakingId(msg.id);
    try {
      const res = await fetch('/api/audio/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: msg.text }),
      });
      const data = (await res.json()) as { audioBase64?: string };
      if (res.ok && data.audioBase64) {
        const audio = new Audio(`data:audio/wav;base64,${data.audioBase64}`);
        audio.onended = () => setSpeakingId(null);
        await audio.play();
        return;
      }
    } catch {
      // Ignore audio playback failure
    }
    setSpeakingId(null);
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void sendMessage(input);
  };

  const handleReset = () => {
    if (typing) return;
    setErrorMsg('');
    setExpandedCite(null);
    setMessages([
      {
        id: 1,
        sender: 'bot',
        text: t.demo.initialBotMessage,
        meta: t.demo.initialMeta,
        confidencePct: 96,
      },
    ]);
  };

  return (
    <section id="demo" className="relative py-24 sm:py-32">
      <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-2xl text-center" data-gsap="reveal">
          <p className="text-xs font-semibold tracking-[0.18em] text-cyan-700 dark:text-cyan-400">
            {t.demo.eyebrow}
          </p>
          <h2
            data-gsap="line-reveal"
            className="mt-3 font-display text-3xl font-bold text-slate-900 dark:text-white sm:text-5xl [text-wrap:balance]"
          >
            {t.demo.title}
          </h2>
          <p className="mt-3 text-base text-slate-600 dark:text-slate-300">{t.demo.subtitle}</p>
        </div>

        <div className="glass-card mt-12 overflow-hidden rounded-3xl">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-100/70 px-6 py-4 dark:border-white/10 dark:bg-white/[0.02]">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-tr from-violet-600 to-cyan-500 text-white">
                <Bot className="h-5 w-5" />
              </div>
              <div>
                <p className="text-sm font-semibold text-slate-900 dark:text-white">
                  {PLATFORM_NAME} Copilot · Streaming &amp; Voix
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  {t.demo.activeChannel} · {channel}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <div
                className="flex gap-1 rounded-xl bg-slate-200/80 p-1 dark:bg-black/40"
                role="tablist"
                aria-label={t.demo.activeChannel}
              >
                {CHANNELS.map((ch) => (
                  <button
                    key={ch}
                    type="button"
                    role="tab"
                    aria-selected={channel === ch}
                    onClick={() => setChannel(ch)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-medium transition whitespace-nowrap shrink-0 ${
                      channel === ch
                        ? 'bg-violet-600 text-white'
                        : 'text-slate-700 hover:text-slate-950 dark:text-slate-400 dark:hover:text-white'
                    }`}
                  >
                    {ch}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={handleReset}
                aria-label={t.demo.resetTitle}
                title={t.demo.resetTitle}
                className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-300 text-slate-600 transition hover:bg-slate-200/70 hover:text-slate-900 dark:border-white/10 dark:text-slate-300 dark:hover:bg-white/10 dark:hover:text-white"
              >
                <RotateCcw className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div ref={listRef} className="h-80 space-y-4 overflow-y-auto p-6" aria-live="polite">
            {messages.map((msg) => {
              const isRtl = /[\u0600-\u06FF]/.test(msg.text);
              return (
                <div
                  key={msg.id}
                  className={`flex items-start gap-3 ${
                    msg.sender === 'user' ? 'justify-end' : 'justify-start'
                  }`}
                >
                  {msg.sender === 'bot' && (
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-cyan-500/15 text-cyan-700 dark:bg-cyan-500/20 dark:text-cyan-300">
                      <Bot className="h-4 w-4" />
                    </div>
                  )}
                  <div className="max-w-[78%] space-y-1.5">
                    <div
                      dir={isRtl ? 'rtl' : 'ltr'}
                      className={`rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                        msg.sender === 'user'
                          ? 'bg-gradient-to-r from-violet-600 to-blue-600 text-white'
                          : 'border border-slate-200 bg-white text-slate-800 dark:border-white/10 dark:bg-slate-900/90 dark:text-slate-200'
                      }`}
                    >
                      {msg.text || '…'}
                    </div>

                    {msg.sender === 'bot' && msg.citations && msg.citations.length > 0 && (
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap gap-1.5">
                          {msg.citations.map((cite, idx) => (
                            <button
                              key={`${msg.id}-cite-${idx}`}
                              type="button"
                              onClick={() =>
                                setExpandedCite(
                                  expandedCite?.msgId === msg.id && expandedCite?.idx === idx
                                    ? null
                                    : { msgId: msg.id, idx }
                                )
                              }
                              className="inline-flex items-center gap-1 rounded-md border border-cyan-500/30 bg-cyan-500/10 px-2 py-0.5 text-[11px] font-medium text-cyan-700 dark:text-cyan-300"
                            >
                              <BookOpen className="h-3 w-3" />
                              <span>
                                [{idx + 1}] {cite.docTitle} ({Math.round(cite.score * 100)}%)
                              </span>
                            </button>
                          ))}
                        </div>
                        {expandedCite?.msgId === msg.id && msg.citations[expandedCite.idx] && (
                          <p className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-xs text-slate-600 dark:border-white/10 dark:bg-slate-950/70 dark:text-slate-300">
                            {msg.citations[expandedCite.idx].text}
                          </p>
                        )}
                      </div>
                    )}

                    {msg.sender === 'bot' && msg.text && (
                      <div className="flex flex-wrap items-center gap-2.5 px-1">
                        {msg.meta && (
                          <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                            {msg.meta}
                          </span>
                        )}
                        {typeof msg.confidencePct === 'number' && (
                          <span className="font-mono text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                            Confiance {msg.confidencePct}%
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => void handlePlayTts(msg)}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-300 px-2 py-0.5 text-[11px] font-medium text-slate-600 hover:text-slate-900 dark:border-white/15 dark:text-slate-300 dark:hover:text-white"
                        >
                          <Volume2 className="h-3 w-3" />
                          <span>{speakingId === msg.id ? 'Lecture…' : 'Écouter'}</span>
                        </button>
                      </div>
                    )}
                  </div>
                  {msg.sender === 'user' && (
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-violet-500/15 text-violet-700 dark:bg-violet-500/20 dark:text-violet-300">
                      <User className="h-4 w-4" />
                    </div>
                  )}
                </div>
              );
            })}

            {typing && (
              <div className="flex items-center gap-2 text-xs text-cyan-700 dark:text-cyan-300">
                <span className="text-slate-600 dark:text-slate-400">{t.demo.typing}</span>
              </div>
            )}

            {errorMsg && (
              <div
                role="alert"
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-700 dark:text-rose-300"
              >
                <div className="flex items-center gap-2">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>{errorMsg}</span>
                </div>
                {lastQueryRef.current && (
                  <button
                    type="button"
                    onClick={() => void sendMessage(lastQueryRef.current)}
                    disabled={typing}
                    className="rounded-lg border border-rose-500/40 bg-white/70 px-2.5 py-1 text-[11px] font-semibold text-rose-700 transition hover:bg-white dark:bg-slate-900/70 dark:text-rose-200 dark:hover:bg-slate-900"
                  >
                    Réessayer
                  </button>
                )}
              </div>
            )}
          </div>

          <div className="flex flex-wrap gap-2 border-t border-slate-200 px-6 py-3 dark:border-white/10">
            {t.demo.quickPrompts.map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => void sendMessage(q)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-700 transition hover:border-cyan-600 hover:text-cyan-700 dark:border-slate-700/80 dark:bg-slate-900/80 dark:text-slate-300 dark:hover:border-cyan-400 dark:hover:text-cyan-300 whitespace-nowrap shrink-0"
              >
                {q}
              </button>
            ))}
          </div>

          <form
            onSubmit={handleSubmit}
            className="flex items-center gap-2.5 border-t border-slate-200 bg-slate-100/70 px-4 py-3 dark:border-white/10 dark:bg-black/30"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={t.demo.placeholder}
              aria-label={t.demo.placeholder}
              className="flex-1 bg-transparent px-2 py-2 text-sm text-slate-900 placeholder:text-slate-500 focus:outline-none dark:text-white"
            />
            <button
              type="button"
              onClick={() => void handleToggleVoiceInput()}
              aria-label={recording ? 'Arrêter la dictée vocale' : 'Dictée vocale'}
              title={recording ? 'Arrêter la dictée vocale' : 'Dictée vocale (Gemini Transcribe)'}
              className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border transition ${
                recording
                  ? 'border-rose-500 bg-rose-600 text-white'
                  : 'border-slate-300 bg-white text-slate-700 hover:border-cyan-500 dark:border-white/15 dark:bg-slate-900 dark:text-slate-200'
              }`}
            >
              {recording ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
            </button>
            <button
              type="submit"
              disabled={typing}
              aria-label={t.demo.send}
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-cyan-500 px-5 py-2.5 text-sm font-semibold text-white transition hover:brightness-110 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <span>{t.demo.send}</span>
              <Send className="h-4 w-4" />
            </button>
          </form>
        </div>
      </div>
    </section>
  );
}
