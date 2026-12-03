import { useState, type MouseEvent } from 'react';
import { Menu, X } from 'lucide-react';
import { PLATFORM_NAME } from '../../config/platform';
import { useAuth } from '../../contexts/AuthContext';
import { useLanguage } from '../../contexts/LanguageContext';
import type { ThemeMode } from '../../hooks/useTheme';
import MagneticButton from '../ui/MagneticButton';
import ThemeToggle from '../ui/ThemeToggle';
import type { ModalMode } from '../ui/TrialModal';

interface NavbarProps {
  onNavigate: (href: string) => void;
  onOpenModal: (mode: ModalMode) => void;
  onOpenStudio: () => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
}

export default function Navbar({
  onNavigate,
  onOpenModal,
  onOpenStudio,
  theme,
  onToggleTheme,
}: NavbarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const { user } = useAuth();
  const { t } = useLanguage();

  const NAV_LINKS = [
    { label: t.nav.features, href: '#features' },
    { label: t.nav.howItWorks, href: '#how-it-works' },
    { label: t.nav.demo, href: '#demo' },
    { label: t.nav.developers, href: '#developers' },
    { label: t.nav.pricing, href: '#pricing' },
  ];

  const handleLinkClick = (e: MouseEvent<HTMLAnchorElement>, href: string) => {
    e.preventDefault();
    setMobileOpen(false);
    onNavigate(href);
  };

  return (
    <header className="fixed top-0 left-0 right-0 z-40 border-b border-slate-200/90 bg-[#F6F8FC]/92 dark:border-white/10 dark:bg-[#05050A]/90">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-8 px-4 py-3.5 sm:px-6 lg:px-8">
        {/* Zone 1 : Wordmark unique */}
        <a
          href="#hero"
          onClick={(e) => handleLinkClick(e, '#hero')}
          className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0"
        >
          {PLATFORM_NAME}
        </a>

        {/* Zone 2 : Liens de navigation concis */}
        <nav aria-label="Navigation principale" className="hidden items-center gap-7 md:flex">
          {NAV_LINKS.map((link) => (
            <a
              key={link.href}
              href={link.href}
              onClick={(e) => handleLinkClick(e, link.href)}
              className="text-sm font-medium text-slate-600 transition-colors hover:text-indigo-700 dark:text-slate-300 dark:hover:text-cyan-300 whitespace-nowrap shrink-0"
            >
              {link.label}
            </a>
          ))}
          <button
            type="button"
            onClick={onOpenStudio}
            className="text-sm font-semibold text-indigo-700 transition-colors hover:text-cyan-600 dark:text-cyan-300 dark:hover:text-white whitespace-nowrap shrink-0"
          >
            {t.nav.studio}
          </button>
        </nav>

        {/* Zone 3 : Mode sombre/clair + Action primaire */}
        <div className="hidden items-center gap-3 shrink-0 md:flex">
          <ThemeToggle theme={theme} onToggle={onToggleTheme} variant="header" />
          <MagneticButton
            onClick={() => (user ? onOpenStudio() : onOpenModal('trial'))}
            className="rounded-xl bg-gradient-to-r from-violet-600 via-blue-600 to-cyan-500 px-5 py-2.5 text-sm font-semibold text-white shadow-md shadow-violet-600/25 hover:brightness-110"
          >
            {user ? t.nav.openStudio : t.nav.freeTrial}
          </MagneticButton>
        </div>

        <div className="flex items-center gap-2 md:hidden">
          <ThemeToggle theme={theme} onToggle={onToggleTheme} variant="header" />
          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-expanded={mobileOpen}
            aria-label={mobileOpen ? t.nav.closeMenu : t.nav.openMenu}
            className="flex h-11 w-11 items-center justify-center rounded-lg text-slate-700 hover:bg-slate-200/70 dark:text-slate-200 dark:hover:bg-white/10"
          >
            {mobileOpen ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="border-t border-slate-200 bg-[#F6F8FC]/95 px-4 py-5 dark:border-white/10 dark:bg-[#05050A]/95 md:hidden">
          <nav aria-label="Navigation mobile" className="flex flex-col space-y-2">
            {NAV_LINKS.map((link) => (
              <a
                key={link.href}
                href={link.href}
                onClick={(e) => handleLinkClick(e, link.href)}
                className="rounded-lg px-3 py-2.5 text-base font-medium text-slate-800 hover:bg-slate-200/60 dark:text-slate-200 dark:hover:bg-white/5"
              >
                {link.label}
              </a>
            ))}
            <button
              type="button"
              onClick={() => {
                setMobileOpen(false);
                onOpenStudio();
              }}
              className="rounded-lg px-3 py-2.5 text-left text-base font-semibold text-indigo-700 hover:bg-slate-200/60 dark:text-cyan-300 dark:hover:bg-white/5"
            >
              {t.nav.studio}
            </button>
            <div className="pt-3">
              <button
                type="button"
                onClick={() => {
                  setMobileOpen(false);
                  if (user) {
                    onOpenStudio();
                  } else {
                    onOpenModal('trial');
                  }
                }}
                className="w-full rounded-xl bg-gradient-to-r from-violet-600 to-cyan-500 py-3 text-sm font-semibold text-white"
              >
                {user ? t.nav.openStudio : t.nav.freeTrial}
              </button>
            </div>
          </nav>
        </div>
      )}
    </header>
  );
}
