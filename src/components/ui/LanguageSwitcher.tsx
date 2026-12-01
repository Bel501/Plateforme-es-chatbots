import { Languages } from 'lucide-react';
import { useLanguage } from '../../contexts/LanguageContext';
import type { AppLanguage } from '../../i18n/translations';

const LANG_OPTIONS: Array<{ code: AppLanguage; label: string }> = [
  { code: 'fr', label: 'FR' },
  { code: 'ar', label: 'AR' },
  { code: 'en', label: 'EN' },
];

interface LanguageSwitcherProps {
  variant?: 'floating' | 'inline';
}

export default function LanguageSwitcher({ variant = 'inline' }: LanguageSwitcherProps) {
  const { lang, setLang } = useLanguage();

  const content = (
    <div
      role="group"
      aria-label="Language selector"
      className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-white p-1 dark:border-white/15 dark:bg-white/5"
    >
      <Languages className="mx-1.5 h-3.5 w-3.5 text-slate-500 dark:text-slate-400" aria-hidden="true" />
      {LANG_OPTIONS.map((opt) => {
        const active = lang === opt.code;
        return (
          <button
            key={opt.code}
            type="button"
            onClick={() => setLang(opt.code)}
            aria-pressed={active}
            className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition whitespace-nowrap shrink-0 ${
              active
                ? 'bg-violet-600 text-white'
                : 'text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/10'
            }`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );

  if (variant === 'floating') {
    return <div className="fixed bottom-5 left-5 z-40">{content}</div>;
  }

  return content;
}
