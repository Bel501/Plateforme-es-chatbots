import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useLanguage } from '../../contexts/LanguageContext';

export default function FaqSection() {
  const [openIndex, setOpenIndex] = useState<number>(0);
  const { t } = useLanguage();

  return (
    <section id="faq" className="relative py-24 sm:py-32">
      <div className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8">
        <div className="text-center" data-gsap="reveal">
          <p className="text-xs font-semibold tracking-[0.18em] text-violet-700 dark:text-violet-400">
            {t.faq.eyebrow}
          </p>
          <h2
            data-gsap="line-reveal"
            className="mt-3 font-display text-3xl font-bold text-slate-900 dark:text-white sm:text-5xl [text-wrap:balance]"
          >
            {t.faq.title}
          </h2>
        </div>

        <div className="mt-12 space-y-4">
          {t.faq.items.map((item, idx) => {
            const isOpen = openIndex === idx;
            return (
              <div key={item.q} className="glass-card overflow-hidden rounded-2xl">
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => setOpenIndex(isOpen ? -1 : idx)}
                  className="flex w-full items-center justify-between gap-4 p-6 text-start"
                >
                  <span className="font-display text-base font-semibold text-slate-900 dark:text-white sm:text-lg">
                    {item.q}
                  </span>
                  <ChevronDown
                    className={`h-5 w-5 shrink-0 text-cyan-700 dark:text-cyan-400 transition-transform duration-200 ${
                      isOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                <AnimatePresence initial={false}>
                  {isOpen && (
                    <motion.div
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.18 }}
                    >
                      <div className="border-t border-slate-200 px-6 pb-6 pt-3 text-sm leading-relaxed text-slate-600 dark:border-white/10 dark:text-slate-300">
                        {item.a}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
