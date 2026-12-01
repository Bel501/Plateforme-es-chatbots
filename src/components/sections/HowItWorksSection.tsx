import { Cpu, Layers, Rocket } from 'lucide-react';
import { useLanguage } from '../../contexts/LanguageContext';

const STEP_ICONS = [Layers, Cpu, Rocket];

export default function HowItWorksSection() {
  const { t } = useLanguage();

  return (
    <section
      id="how-it-works"
      data-gsap-pin="how-it-works"
      className="relative py-24 sm:py-32"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-2xl text-center" data-gsap="reveal">
          <p className="text-xs font-semibold tracking-[0.18em] text-violet-700 dark:text-violet-400">
            {t.howItWorks.eyebrow}
          </p>
          <h2
            data-gsap="line-reveal"
            className="mt-3 font-display text-3xl font-bold text-slate-900 dark:text-white sm:text-5xl [text-wrap:balance]"
          >
            {t.howItWorks.titleStart}
            <span className="text-gradient">{t.howItWorks.titleHighlight}</span>
          </h2>
        </div>

        <div className="mt-16 grid gap-8 lg:grid-cols-3">
          {t.howItWorks.steps.map((step, index) => {
            const Icon = STEP_ICONS[index % STEP_ICONS.length];
            return (
              <div
                key={step.num}
                data-gsap-step={index}
                className="glass-card relative rounded-2xl p-8 transition-colors duration-300"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-3xl font-bold text-slate-300 dark:text-white/25 tabular-nums">
                    {step.num}
                  </span>
                  <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-cyan-600/20 bg-gradient-to-tr from-violet-600/15 to-cyan-500/15 text-indigo-700 dark:border-cyan-400/25 dark:from-violet-600/25 dark:to-cyan-500/25 dark:text-cyan-300">
                    <Icon className="h-6 w-6" />
                  </div>
                </div>
                <h3 className="mt-6 font-display text-2xl font-bold text-slate-900 dark:text-white">
                  {step.num}. {step.title}
                </h3>
                <p className="mt-1.5 text-xs font-semibold tracking-wider text-cyan-700 dark:text-cyan-400">
                  {step.subtitle}
                </p>
                <p className="mt-4 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                  {step.desc}
                </p>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
