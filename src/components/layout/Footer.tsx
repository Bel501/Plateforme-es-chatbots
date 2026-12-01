import type { MouseEvent } from 'react';
import { PLATFORM_NAME, CONTACT_EMAIL } from '../../config/platform';
import { useLanguage } from '../../contexts/LanguageContext';
import type { ThemeMode } from '../../hooks/useTheme';
import LanguageSwitcher from '../ui/LanguageSwitcher';
import type { LegalTab } from '../ui/LegalModal';
import SocialShareBar from '../ui/SocialShareBar';
import ThemeToggle from '../ui/ThemeToggle';

interface FooterProps {
  onNavigate: (href: string) => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onOpenLegal: (tab: LegalTab) => void;
  onOpenStudio: () => void;
}

export default function Footer({
  onNavigate,
  theme,
  onToggleTheme,
  onOpenLegal,
  onOpenStudio,
}: FooterProps) {
  const year = new Date().getFullYear();
  const { t } = useLanguage();

  const handleNav = (e: MouseEvent<HTMLAnchorElement>, href: string) => {
    e.preventDefault();
    onNavigate(href);
  };

  return (
    <footer className="relative border-t border-slate-200 bg-slate-100/90 py-16 dark:border-white/10 dark:bg-[#040408]">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <SocialShareBar />

        <div className="grid gap-10 md:grid-cols-2 lg:grid-cols-4">
          <div>
            <div className="font-display text-xl font-bold tracking-tight text-slate-900 dark:text-white">
              {PLATFORM_NAME}
            </div>
            <p className="mt-4 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
              {t.footer.tagline}
            </p>
            <p className="mt-4 text-xs text-slate-600 dark:text-slate-400">{CONTACT_EMAIL}</p>
          </div>

          <div>
            <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-200">
              {t.footer.product}
            </h3>
            <ul className="mt-4 space-y-2.5 text-sm text-slate-600 dark:text-slate-400">
              <li>
                <a href="#features" onClick={(e) => handleNav(e, '#features')} className="hover:text-indigo-700 dark:hover:text-cyan-300">
                  {t.footer.visualBuilder}
                </a>
              </li>
              <li>
                <a href="#how-it-works" onClick={(e) => handleNav(e, '#how-it-works')} className="hover:text-indigo-700 dark:hover:text-cyan-300">
                  {t.footer.workflow}
                </a>
              </li>
              <li>
                <a href="#demo" onClick={(e) => handleNav(e, '#demo')} className="hover:text-indigo-700 dark:hover:text-cyan-300">
                  {t.footer.interactiveDemo}
                </a>
              </li>
              <li>
                <a href="#pricing" onClick={(e) => handleNav(e, '#pricing')} className="hover:text-indigo-700 dark:hover:text-cyan-300">
                  {t.footer.transparentPricing}
                </a>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-200">
              {t.footer.developers}
            </h3>
            <ul className="mt-4 space-y-2.5 text-sm text-slate-600 dark:text-slate-400">
              <li>
                <a href="#developers" onClick={(e) => handleNav(e, '#developers')} className="hover:text-indigo-700 dark:hover:text-cyan-300">
                  {t.footer.restDocs}
                </a>
              </li>
              <li>
                <a href="#developers" onClick={(e) => handleNav(e, '#developers')} className="hover:text-indigo-700 dark:hover:text-cyan-300">
                  {t.footer.sdks}
                </a>
              </li>
              <li>
                <a href="#use-cases" onClick={(e) => handleNav(e, '#use-cases')} className="hover:text-indigo-700 dark:hover:text-cyan-300">
                  {t.footer.useCases}
                </a>
              </li>
              <li>
                <button
                  type="button"
                  onClick={onOpenStudio}
                  className="text-left font-medium text-indigo-700 hover:underline dark:text-cyan-300"
                >
                  {t.footer.studioAccess}
                </button>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-200">
              {t.footer.compliance}
            </h3>
            <ul className="mt-4 space-y-2.5 text-sm text-slate-600 dark:text-slate-400">
              <li>
                <button
                  type="button"
                  onClick={() => onOpenLegal('gdpr')}
                  className="text-left hover:text-indigo-700 dark:hover:text-cyan-300"
                >
                  {t.footer.euHosting}
                </button>
              </li>
              <li>{t.footer.encryption}</li>
              <li>
                <button
                  type="button"
                  onClick={() => onOpenLegal('privacy')}
                  className="text-left hover:text-indigo-700 dark:hover:text-cyan-300"
                >
                  {t.footer.privacy}
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onOpenLegal('terms')}
                  className="text-left hover:text-indigo-700 dark:hover:text-cyan-300"
                >
                  {t.footer.terms}
                </button>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-12 flex flex-col items-center justify-between gap-4 border-t border-slate-200 pt-8 text-xs text-slate-600 dark:border-white/10 dark:text-slate-400 sm:flex-row">
          <p>© {year} {PLATFORM_NAME}. {t.footer.rights}</p>
          <div className="flex flex-wrap items-center gap-3">
            <LanguageSwitcher variant="inline" />
            <ThemeToggle theme={theme} onToggle={onToggleTheme} variant="inline" />
          </div>
        </div>
      </div>
    </footer>
  );
}
