import { useState } from 'react';
import { Headphones, HeartPulse, ShoppingBag, Users } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useLanguage } from '../../contexts/LanguageContext';

const CASE_ICONS = {
  support: Headphones,
  ecommerce: ShoppingBag,
  hr: Users,
  health: HeartPulse,
} as const;

export default function UseCasesSection() {
  const { t } = useLanguage();
  const [activeId, setActiveId] = useState<'support' | 'ecommerce' | 'hr' | 'health'>('support');
  const current = t.useCases.items.find((u) => u.id === activeId) ?? t.useCases.items[0];

  return (
    <section id="use-cases" className="relative py-24 sm:py-32">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="max-w-2xl" data-gsap="reveal">
          <p className="text-xs font-semibold tracking-[0.18em] text-violet-700 dark:text-violet-400">
            {t.useCases.eyebrow}
          </p>
          <h2
            data-gsap="line-reveal"
            className="mt-3 font-display text-3xl font-bold text-slate-900 dark:text-white sm:text-5xl [text-wrap:balance]"
          >
            {t.useCases.title}
          </h2>
        </div>

        <div
          className="mt-10 flex flex-wrap gap-3"
          role="tablist"
          aria-label={t.useCases.eyebrow}
        >
          {t.useCases.items.map((item) => {
            const Icon = CASE_ICONS[item.id];
            const active = item.id === activeId;
            return (
              <button
                key={item.id}
                role="tab"
                aria-selected={active}
                type="button"
                onClick={() => setActiveId(item.id)}
                className={`inline-flex items-center gap-2.5 rounded-2xl px-5 py-3 text-sm font-semibold transition whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-gradient-to-r from-violet-600 to-cyan-500 text-white shadow-lg shadow-violet-600/25'
                    : 'glass-card text-slate-700 hover:text-slate-950 dark:text-slate-300 dark:hover:text-white'
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        <AnimatePresence mode="wait">
          <motion.div
            key={current.id}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.2 }}
            className="glass-card mt-8 grid gap-8 rounded-3xl p-8 sm:p-12 lg:grid-cols-12 lg:items-center"
          >
            <div className="lg:col-span-7">
              <p className="text-xs font-semibold text-cyan-700 dark:text-cyan-300 tabular-nums">
                {current.metric}
              </p>
              <h3 className="mt-3 font-display text-2xl font-bold text-slate-900 dark:text-white sm:text-3xl">
                {current.title}
              </h3>
              <p className="mt-4 text-base leading-relaxed text-slate-600 dark:text-slate-300">
                {current.desc}
              </p>
            </div>

            <div className="lg:col-span-5">
              <ul className="space-y-4 border-t border-slate-200 pt-6 dark:border-white/10 lg:border-t-0 lg:border-l lg:pl-8 lg:pt-0">
                {current.bullets.map((b) => (
                  <li key={b} className="text-sm leading-relaxed text-slate-700 dark:text-slate-200">
                    — {b}
                  </li>
                ))}
              </ul>
            </div>
          </motion.div>
        </AnimatePresence>
      </div>
    </section>
  );
}
