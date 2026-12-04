import { useState } from 'react';
import { Check } from 'lucide-react';
import { useLanguage } from '../../contexts/LanguageContext';
import MagneticButton from '../ui/MagneticButton';
import type { ModalMode } from '../ui/TrialModal';

interface PricingSectionProps {
  onOpenModal: (mode: ModalMode) => void;
}

export default function PricingSection({ onOpenModal }: PricingSectionProps) {
  const [annual, setAnnual] = useState(true);
  const { t } = useLanguage();

  return (
    <section id="pricing" className="relative py-24 sm:py-32">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-2xl text-center" data-gsap="reveal">
          <p className="text-xs font-semibold tracking-[0.18em] text-cyan-700 dark:text-cyan-400">
            {t.pricing.eyebrow}
          </p>
          <h2
            data-gsap="line-reveal"
            className="mt-3 font-display text-3xl font-bold text-slate-900 dark:text-white sm:text-5xl [text-wrap:balance]"
          >
            {t.pricing.title}
          </h2>

          <div
            className="mt-8 inline-flex items-center gap-2 rounded-2xl border border-slate-300 bg-white/80 p-1.5 dark:border-white/10 dark:bg-white/5"
            role="group"
            aria-label={t.pricing.eyebrow}
          >
            <button
              type="button"
              onClick={() => setAnnual(false)}
              aria-pressed={!annual}
              className={`rounded-xl px-4 py-2 text-xs font-semibold transition whitespace-nowrap shrink-0 ${
                !annual
                  ? 'bg-violet-600 text-white'
                  : 'text-slate-700 hover:text-slate-950 dark:text-slate-300 dark:hover:text-white'
              }`}
            >
              {t.pricing.monthly}
            </button>
            <button
              type="button"
              onClick={() => setAnnual(true)}
              aria-pressed={annual}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition whitespace-nowrap shrink-0 ${
                annual
                  ? 'bg-violet-600 text-white'
                  : 'text-slate-700 hover:text-slate-950 dark:text-slate-300 dark:hover:text-white'
              }`}
            >
              <span>{t.pricing.annual}</span>
            </button>
          </div>

          <p className="mt-4 text-xs text-slate-600 dark:text-slate-300 sm:text-sm">
            {t.pricing.paymentNote}
          </p>
        </div>

        <div className="mt-14 grid gap-8 lg:grid-cols-3">
          {t.pricing.plans.map((plan) => (
            <div
              key={plan.name}
              className={`glass-card relative flex flex-col justify-between rounded-3xl p-8 ${
                plan.highlighted
                  ? 'border-cyan-600/50 shadow-2xl shadow-violet-600/15 dark:border-cyan-400/50 dark:shadow-violet-600/20 lg:-translate-y-2'
                  : ''
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
                    {plan.name}
                  </h3>
                  {plan.highlighted && (
                    <span className="text-xs font-semibold text-cyan-700 dark:text-cyan-300">
                      {t.pricing.recommended}
                    </span>
                  )}
                </div>
                <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">{plan.desc}</p>

                <div className="mt-6 flex items-baseline gap-1.5 tabular-nums">
                  <span className="font-display text-5xl font-bold text-slate-900 dark:text-white">
                    {annual ? plan.yearly : plan.monthly} {t.pricing.currency}
                  </span>
                  <span className="text-sm text-slate-600 dark:text-slate-400">
                    {t.pricing.perMonth}
                  </span>
                </div>

                <ul className="mt-8 space-y-3.5">
                  {plan.features.map((feat) => (
                    <li
                      key={feat}
                      className="flex items-start gap-3 text-sm text-slate-700 dark:text-slate-200"
                    >
                      <Check className="mt-0.5 h-4 w-4 shrink-0 text-cyan-600 dark:text-cyan-400" />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <MagneticButton
                onClick={() => onOpenModal(plan.name === 'Enterprise' ? 'demo' : 'trial')}
                className={`mt-8 w-full rounded-xl py-3.5 text-sm font-semibold transition ${
                  plan.highlighted
                    ? 'bg-gradient-to-r from-violet-600 to-cyan-500 text-white shadow-lg shadow-violet-600/25 hover:brightness-110'
                    : 'border border-slate-300 bg-white text-slate-900 hover:bg-slate-100 dark:border-slate-700 dark:bg-white/5 dark:text-white dark:hover:bg-white/10'
                }`}
              >
                {plan.name === 'Enterprise' ? t.pricing.contactTeam : t.pricing.startTrial}
              </MagneticButton>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
