import { Moon, Sun } from 'lucide-react';
import { useLanguage } from '../../contexts/LanguageContext';
import type { ThemeMode } from '../../hooks/useTheme';

interface ThemeToggleProps {
  theme: ThemeMode;
  onToggle: () => void;
  variant?: 'floating' | 'inline' | 'header';
}

export default function ThemeToggle({
  theme,
  onToggle,
  variant = 'header',
}: ThemeToggleProps) {
  const isDark = theme === 'dark';
  const { t } = useLanguage();

  if (variant === 'header') {
    return (
      <button
        type="button"
        onClick={onToggle}
        aria-label={isDark ? t.theme.toLight : t.theme.toDark}
        title={isDark ? t.theme.toLight : t.theme.toDark}
        className="inline-flex h-10 items-center gap-2 rounded-xl border border-slate-300/90 bg-white/90 px-3 text-xs font-semibold text-slate-800 transition hover:border-indigo-500/50 hover:bg-slate-100 dark:border-white/15 dark:bg-white/5 dark:text-slate-100 dark:hover:border-cyan-400/50 dark:hover:bg-white/10 whitespace-nowrap shrink-0"
      >
        {isDark ? (
          <>
            <Sun className="h-4 w-4 text-amber-400" aria-hidden="true" />
            <span className="hidden lg:inline">{t.theme.light}</span>
          </>
        ) : (
          <>
            <Moon className="h-4 w-4 text-indigo-600" aria-hidden="true" />
            <span className="hidden lg:inline">{t.theme.dark}</span>
          </>
        )}
      </button>
    );
  }

  if (variant === 'inline') {
    return (
      <button
        type="button"
        onClick={onToggle}
        aria-label={isDark ? t.theme.toLight : t.theme.toDark}
        className="inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 transition hover:bg-slate-100 dark:border-white/15 dark:bg-white/5 dark:text-slate-200 dark:hover:bg-white/10 whitespace-nowrap shrink-0"
      >
        {isDark ? (
          <>
            <Sun className="h-4 w-4 text-amber-400" aria-hidden="true" />
            <span>{t.theme.toLight}</span>
          </>
        ) : (
          <>
            <Moon className="h-4 w-4 text-indigo-600" aria-hidden="true" />
            <span>{t.theme.toDark}</span>
          </>
        )}
      </button>
    );
  }

  return (
    <div className="fixed top-20 right-5 z-40">
      <button
        type="button"
        onClick={onToggle}
        data-magnetic
        aria-label={isDark ? t.theme.toLight : t.theme.toDark}
        className="glass-card inline-flex min-h-[44px] items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold text-slate-800 transition hover:border-indigo-500/40 dark:text-slate-100 dark:hover:border-cyan-400/50 whitespace-nowrap shrink-0"
      >
        {isDark ? (
          <>
            <Sun className="h-4 w-4 text-amber-400" aria-hidden="true" />
            <span>{t.theme.light}</span>
          </>
        ) : (
          <>
            <Moon className="h-4 w-4 text-indigo-600" aria-hidden="true" />
            <span>{t.theme.dark}</span>
          </>
        )}
      </button>
    </div>
  );
}
