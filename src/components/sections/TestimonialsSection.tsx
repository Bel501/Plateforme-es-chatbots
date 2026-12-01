import { useState } from 'react';
import { ChevronLeft, ChevronRight, Quote } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useLanguage } from '../../contexts/LanguageContext';

export default function TestimonialsSection() {
  const [index, setIndex] = useState(0);
  const { t } = useLanguage();
  const list = t.testimonials.items;

  const prev = () => setIndex((i) => (i - 1 + list.length) % list.length);
  const next = () => setIndex((i) => (i + 1) % list.length);

  const current = list[index % list.length];

  return (
    <section aria-label="Témoignages clients" className="relative py-24 sm:py-32">
      <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
        <div className="glass-card relative overflow-hidden rounded-3xl p-8 text-center sm:p-14">
          <Quote className="mx-auto h-9 w-9 text-cyan-600/60 dark:text-cyan-400/60" aria-hidden="true" />

          <div className="mt-6 flex min-h-[160px] items-center justify-center">
            <AnimatePresence mode="wait">
              <motion.div
                key={`${index}-${current.author}`}
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
                transition={{ duration: 0.22 }}
              >
                <p className="font-display text-xl leading-relaxed text-slate-900 dark:text-white sm:text-2xl [text-wrap:balance]">
                  “{current.quote}”
                </p>
                <div className="mt-6">
                  <p className="font-semibold text-cyan-700 dark:text-cyan-300">{current.author}</p>
                  <p className="text-xs text-slate-600 dark:text-slate-400">{current.role}</p>
                </div>
              </motion.div>
            </AnimatePresence>
          </div>

          <div className="mt-8 flex items-center justify-center gap-4">
            <button
              type="button"
              onClick={prev}
              aria-label={t.testimonials.prev}
              className="flex h-10 w-10 items-center justify-center rounded-full border border-slate-300 text-slate-700 transition hover:border-cyan-600 hover:text-slate-950 dark:border-white/10 dark:text-slate-300 dark:hover:border-cyan-400 dark:hover:text-white"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>

            <div className="flex items-center gap-2">
              {list.map((_, i) => (
                <button
                  key={i}
                  type="button"
                  aria-label={`${i + 1}`}
                  aria-current={i === index ? 'true' : undefined}
                  onClick={() => setIndex(i)}
                  className={`h-2 rounded-full transition-all ${
                    i === index
                      ? 'w-7 bg-cyan-600 dark:bg-cyan-400'
                      : 'w-2.5 bg-slate-300 hover:bg-slate-400 dark:bg-slate-600 dark:hover:bg-slate-400'
                  }`}
                />
              ))}
            </div>

            <button
              type="button"
              onClick={next}
              aria-label={t.testimonials.next}
              className="flex h-10 w-10 items-center justify-center rounded-full border border-slate-300 text-slate-700 transition hover:border-cyan-600 hover:text-slate-950 dark:border-white/10 dark:text-slate-300 dark:hover:border-cyan-400 dark:hover:text-white"
            >
              <ChevronRight className="h-5 w-5" />
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
