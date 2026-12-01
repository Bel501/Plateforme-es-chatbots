import { ArrowRight } from 'lucide-react';
import MagneticButton from '../ui/MagneticButton';
import { PLATFORM_NAME } from '../../config/platform';
import { useLanguage } from '../../contexts/LanguageContext';
import type { ModalMode } from '../ui/TrialModal';

interface FinalCtaSectionProps {
  onOpenModal: (mode: ModalMode) => void;
}

export default function FinalCtaSection({ onOpenModal }: FinalCtaSectionProps) {
  const { t } = useLanguage();

  return (
    <section className="relative pt-24 pb-32 sm:pt-32 sm:pb-40">
      <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
        <div className="glass-card relative overflow-hidden rounded-3xl p-10 text-center sm:p-16">
          <div className="pointer-events-none absolute -top-24 left-1/2 h-64 w-64 -translate-x-1/2 rounded-full bg-gradient-to-tr from-violet-600/20 to-cyan-400/20 blur-3xl dark:from-violet-600/30 dark:to-cyan-400/30" />

          <div className="relative z-10">
            <h2 className="font-display text-3xl font-bold text-slate-900 dark:text-white sm:text-5xl [text-wrap:balance]">
              {t.finalCta.titleStart}{' '}
              <span className="text-gradient">{PLATFORM_NAME}</span> ?
            </h2>
            <p className="mx-auto mt-4 max-w-2xl text-base text-slate-600 dark:text-slate-300">
              {t.finalCta.subtitle}
            </p>

            <div className="mt-9 flex flex-wrap items-center justify-center gap-4">
              <MagneticButton
                onClick={() => onOpenModal('trial')}
                className="inline-flex items-center gap-2.5 rounded-2xl bg-gradient-to-r from-violet-600 via-blue-600 to-cyan-500 px-8 py-4 text-sm font-semibold text-white shadow-xl shadow-violet-600/25 hover:brightness-110"
              >
                <span>{t.finalCta.ctaTrial}</span>
                <ArrowRight className="h-4 w-4" />
              </MagneticButton>

              <MagneticButton
                onClick={() => onOpenModal('demo')}
                className="rounded-2xl border border-slate-300 bg-white px-8 py-4 text-sm font-semibold text-slate-900 hover:bg-slate-100 dark:border-slate-700 dark:bg-white/5 dark:text-white dark:hover:bg-white/10"
              >
                {t.finalCta.ctaDemo}
              </MagneticButton>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
