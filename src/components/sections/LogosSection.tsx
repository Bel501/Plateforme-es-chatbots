import { useLanguage } from '../../contexts/LanguageContext';

const PARTNERS = [
  'NovaRetail',
  'MedLink Santé',
  'FinPulse',
  'AtlasPay',
  'CarthageCloud',
  'VeloceLogistics',
  'Kinetix RH',
  'Lumia Telecom',
];

export default function LogosSection() {
  const { t } = useLanguage();

  return (
    <section
      aria-label={t.logos.heading}
      className="overflow-hidden border-y border-slate-200 bg-slate-100/80 py-10 dark:border-white/10 dark:bg-[#070914]/80"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <p className="text-center text-xs font-semibold tracking-[0.18em] text-slate-600 dark:text-slate-400">
          {t.logos.heading}
        </p>
      </div>

      <div className="relative mt-6 flex overflow-hidden">
        <div className="flex min-w-full shrink-0 items-center justify-around gap-12 px-6 animate-marquee">
          {[...PARTNERS, ...PARTNERS].map((brand, idx) => (
            <div
              key={`${brand}-${idx}`}
              className="font-display text-lg font-semibold tracking-tight text-slate-600 transition-colors hover:text-indigo-700 dark:text-slate-400 dark:hover:text-cyan-300 whitespace-nowrap"
            >
              {brand}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
