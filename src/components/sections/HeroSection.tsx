import { ArrowRight, Play } from 'lucide-react';
import { motion } from 'motion/react';
import MagneticButton from '../ui/MagneticButton';
import { PLATFORM_NAME } from '../../config/platform';
import { useLanguage } from '../../contexts/LanguageContext';
import type { ModalMode } from '../ui/TrialModal';

interface HeroSectionProps {
  onOpenModal: (mode: ModalMode) => void;
  onScrollToDemo: () => void;
}

export default function HeroSection({ onOpenModal, onScrollToDemo }: HeroSectionProps) {
  const { t } = useLanguage();

  return (
    <section id="hero" className="relative flex min-h-screen items-center pt-28 pb-20">
      <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="max-w-2xl" data-gsap-parallax="0.12">
          <motion.p
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45 }}
            className="text-xs font-semibold tracking-[0.14em] text-cyan-700 dark:text-cyan-300"
          >
            {t.hero.eyebrow}
          </motion.p>

          <motion.h1
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.08 }}
            className="mt-5 font-display text-[clamp(2.35rem,4.5vw,4.15rem)] font-extrabold leading-[1.06] tracking-tight text-slate-900 dark:text-white [text-wrap:balance]"
          >
            {t.hero.titleStart}
            <span className="text-gradient">{t.hero.titleHighlight}</span>
            {t.hero.titleEnd}
          </motion.h1>

          <motion.p
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.16 }}
            className="mt-6 max-w-xl text-base leading-relaxed text-slate-600 dark:text-slate-300 sm:text-lg"
          >
            {PLATFORM_NAME} {t.hero.subtitle}
          </motion.p>

          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.24 }}
            className="mt-9 flex flex-wrap items-center gap-4"
          >
            <MagneticButton
              onClick={() => onOpenModal('trial')}
              className="group inline-flex items-center gap-2.5 rounded-2xl bg-gradient-to-r from-violet-600 via-blue-600 to-cyan-500 px-7 py-4 text-sm font-semibold text-white shadow-xl shadow-violet-600/25 hover:brightness-110"
            >
              <span>{t.hero.ctaPrimary}</span>
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
            </MagneticButton>

            <MagneticButton
              onClick={onScrollToDemo}
              className="inline-flex items-center gap-2.5 rounded-2xl border border-slate-300 bg-white/90 px-7 py-4 text-sm font-semibold text-slate-900 transition hover:border-cyan-600/60 hover:bg-white dark:border-slate-700/80 dark:bg-slate-900/75 dark:text-slate-100 dark:hover:border-cyan-400/60 dark:hover:bg-slate-800/80"
            >
              <Play className="h-4 w-4 text-cyan-600 dark:text-cyan-400" />
              <span>{t.hero.ctaDemo}</span>
            </MagneticButton>
          </motion.div>

          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.75, delay: 0.36 }}
            className="mt-10 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs font-medium text-slate-600 dark:text-slate-400 tabular-nums"
          >
            <span>{t.hero.meta1}</span>
            <span aria-hidden="true">·</span>
            <span>{t.hero.meta2}</span>
            <span aria-hidden="true">·</span>
            <span>{t.hero.meta3}</span>
          </motion.div>
        </div>
      </div>
    </section>
  );
}
