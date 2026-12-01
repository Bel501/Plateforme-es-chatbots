import { BarChart3, BookOpen, Globe2, Share2, Workflow } from 'lucide-react';
import { motion } from 'motion/react';
import { useLanguage } from '../../contexts/LanguageContext';

const ICONS = [Workflow, Globe2, Share2, BookOpen, BarChart3];
const ACCENTS = [
  'from-violet-500/12 to-indigo-500/5',
  'from-cyan-500/12 to-blue-500/5',
  'from-blue-500/12 to-violet-500/5',
  'from-emerald-500/12 to-cyan-500/5',
  'from-indigo-500/12 to-cyan-500/5',
];

export default function FeaturesSection() {
  const { t } = useLanguage();

  return (
    <section id="features" className="relative py-24 sm:py-32">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="max-w-2xl" data-gsap="reveal">
          <p className="text-xs font-semibold tracking-[0.18em] text-cyan-700 dark:text-cyan-400">
            {t.features.eyebrow}
          </p>
          <h2
            data-gsap="line-reveal"
            className="mt-3 font-display text-3xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-5xl [text-wrap:balance]"
          >
            {t.features.title}
          </h2>
          <p className="mt-4 text-base leading-relaxed text-slate-600 dark:text-slate-300">
            {t.features.subtitle}
          </p>
        </div>

        <div className="mt-14 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {t.features.items.map((feat, i) => {
            const Icon = ICONS[i % ICONS.length];
            const accent = ACCENTS[i % ACCENTS.length];
            return (
              <motion.article
                key={feat.kicker}
                whileHover={{ y: -5 }}
                transition={{ duration: 0.18 }}
                className={`glass-card group relative overflow-hidden rounded-2xl p-7 ${
                  i === 0 ? 'lg:col-span-2' : ''
                }`}
              >
                <div
                  className={`pointer-events-none absolute inset-0 bg-gradient-to-br ${accent} opacity-0 transition-opacity duration-200 group-hover:opacity-100`}
                />
                <div className="relative z-10">
                  <div className="flex items-center justify-between gap-4">
                    <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                      {feat.kicker}
                    </span>
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-slate-100 text-indigo-700 dark:border-white/10 dark:bg-white/5 dark:text-cyan-300">
                      <Icon className="h-5 w-5" />
                    </div>
                  </div>
                  <h3 className="mt-5 font-display text-xl font-bold text-slate-900 dark:text-white">
                    {feat.title}
                  </h3>
                  <p className="mt-2.5 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                    {feat.desc}
                  </p>
                </div>
              </motion.article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
