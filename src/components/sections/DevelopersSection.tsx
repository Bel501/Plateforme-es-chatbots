import { useState } from 'react';
import { Check, Copy, Terminal } from 'lucide-react';
import { useLanguage } from '../../contexts/LanguageContext';

const CODE_SNIPPETS = {
  nodejs: `import { TuniFlowClient } from '@tuniflow/sdk';

const client = new TuniFlowClient({ apiKey: process.env.TUNIFLOW_KEY });

const reply = await client.agents.chat({
  agentId: 'agt_support_fr_ar',
  channel: 'whatsapp',
  locale: 'auto', // Détecte FR, AR, Derja, EN
  message: 'Où est ma commande #4821 ?',
  ragSources: ['kb_orders_2026']
});

console.log(reply.text, reply.latencyMs);`,

  python: `from tuniflow import TuniFlowClient

client = TuniFlowClient(api_key="syn_live_94f8a...")

reply = client.agents.chat(
    agent_id="agt_support_fr_ar",
    channel="slack",
    locale="auto",
    message="أين وصل طلبي رقم 4821؟",
    stream=True
)

for chunk in reply:
    print(chunk.delta, end="")`,

  curl: `curl -X POST /api/v1/agents/chat \\
  -H "Authorization: Bearer syn_live_94f8a..." \\
  -H "Content-Type: application/json" \\
  -d '{
    "agentId": "agt_support_fr_ar",
    "channel": "web",
    "message": "Je souhaite parler à un conseiller"
  }'`,
} as const;

type LangKey = keyof typeof CODE_SNIPPETS;

function HighlightedCode({ code }: { code: string }) {
  const tokens = code.split(
    /('.*?'|".*?"|\b(?:import|from|const|await|new|def|for|in|print|curl|POST|true|false)\b|\/\/.*|#.*)/g
  );

  return (
    <pre dir="ltr" className="overflow-x-auto p-6 text-left font-mono text-xs leading-6 sm:text-sm">
      <code>
        {tokens.map((part, i) => {
          if (!part) return null;
          if (/^['"]/.test(part)) {
            return (
              <span key={i} className="text-emerald-300">
                {part}
              </span>
            );
          }
          if (/^(\/\/|#)/.test(part)) {
            return (
              <span key={i} className="italic text-slate-400">
                {part}
              </span>
            );
          }
          if (
            /^(import|from|const|await|new|def|for|in|print|curl|POST|true|false)$/.test(part)
          ) {
            return (
              <span key={i} className="font-medium text-violet-300">
                {part}
              </span>
            );
          }
          return (
            <span key={i} className="text-slate-100">
              {part}
            </span>
          );
        })}
      </code>
    </pre>
  );
}

export default function DevelopersSection() {
  const [lang, setLang] = useState<LangKey>('nodejs');
  const [copied, setCopied] = useState(false);
  const { t } = useLanguage();

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(CODE_SNIPPETS[lang]);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard blocked in restricted context
    }
  };

  return (
    <section id="developers" className="relative py-24 sm:py-32">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid gap-12 lg:grid-cols-12 lg:items-center">
          <div className="lg:col-span-5" data-gsap="reveal">
            <div className="inline-flex items-center gap-2 text-xs font-semibold tracking-[0.16em] text-cyan-700 dark:text-cyan-400">
              <Terminal className="h-4 w-4" />
              <span>{t.developers.eyebrow}</span>
            </div>
            <h2
              data-gsap="line-reveal"
              className="mt-3 font-display text-3xl font-bold text-slate-900 dark:text-white sm:text-4xl [text-wrap:balance]"
            >
              {t.developers.title}
            </h2>
            <p className="mt-4 text-base leading-relaxed text-slate-600 dark:text-slate-300">
              {t.developers.subtitle}
            </p>
            <ul className="mt-6 space-y-2.5 text-sm text-slate-600 dark:text-slate-300 tabular-nums">
              {t.developers.bullets.map((b) => (
                <li key={b}>— {b}</li>
              ))}
            </ul>
          </div>

          <div className="lg:col-span-7">
            <div className="overflow-hidden rounded-2xl border border-slate-300 bg-[#0b0f1f] shadow-xl dark:border-slate-700/60 dark:bg-[#080a16]">
              <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
                <div className="flex gap-1.5" role="tablist" aria-label="Langage SDK">
                  {(
                    [
                      { id: 'nodejs', label: 'Node.js' },
                      { id: 'python', label: 'Python' },
                      { id: 'curl', label: 'cURL' },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={lang === tab.id}
                      onClick={() => setLang(tab.id)}
                      className={`rounded-lg px-3 py-1.5 font-mono text-xs transition whitespace-nowrap shrink-0 ${
                        lang === tab.id
                          ? 'border border-cyan-400/30 bg-violet-600/35 text-cyan-300'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={handleCopy}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 px-3 py-1.5 text-xs text-slate-200 transition hover:bg-white/10 whitespace-nowrap shrink-0"
                >
                  {copied ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-400" />
                      <span>{t.developers.copied}</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      <span>{t.developers.copy}</span>
                    </>
                  )}
                </button>
              </div>

              <HighlightedCode code={CODE_SNIPPETS[lang]} />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
