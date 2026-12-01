import { useEffect, useState } from 'react';
import { Check, Link2, Share2 } from 'lucide-react';
import { motion } from 'motion/react';
import { PLATFORM_DOMAIN, PLATFORM_NAME, PLATFORM_TAGLINE } from '../../config/platform';
import { useLanguage } from '../../contexts/LanguageContext';
import { useReducedMotion } from '../../hooks/useReducedMotion';

function LinkedInIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className="h-4 w-4 shrink-0">
      <path d="M19 3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14m-.5 15.5v-5.3a3.26 3.26 0 0 0-3.26-3.26c-.85 0-1.84.52-2.28 1.3v-1.11h-2.79v8.37h2.79v-4.93c0-.77.62-1.4 1.39-1.4a1.4 1.4 0 0 1 1.4 1.4v4.93h2.75M6.88 8.56a1.68 1.68 0 0 0 1.68-1.68c0-.93-.75-1.69-1.68-1.69a1.69 1.69 0 0 0-1.69 1.69c0 .93.76 1.68 1.69 1.68m1.39 9.94v-8.37H5.5v8.37h2.77Z" />
    </svg>
  );
}

function TwitterIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className="h-4 w-4 shrink-0">
      <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
    </svg>
  );
}

export default function SocialShareBar() {
  const [shareUrl, setShareUrl] = useState(`https://${PLATFORM_DOMAIN}`);
  const [copied, setCopied] = useState(false);
  const reducedMotion = useReducedMotion();
  const { t } = useLanguage();

  useEffect(() => {
    if (typeof window !== 'undefined' && window.location.href) {
      setShareUrl(window.location.href);
    }
  }, []);

  const encodedUrl = encodeURIComponent(shareUrl);
  const shareText = encodeURIComponent(`${PLATFORM_NAME} — ${PLATFORM_TAGLINE}`);

  const linkedInHref = `https://www.linkedin.com/sharing/share-offsite/?url=${encodedUrl}`;
  const twitterHref = `https://twitter.com/intent/tweet?text=${shareText}&url=${encodedUrl}`;

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard API unavailable in restricted context
    }
  };

  return (
    <motion.aside
      aria-label={t.share.title}
      initial={reducedMotion ? false : { opacity: 0, y: 12 }}
      whileInView={reducedMotion ? undefined : { opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.4 }}
      transition={{ duration: 0.25 }}
      className="glass-card relative -mt-24 mb-12 flex flex-col items-start justify-between gap-4 rounded-2xl px-6 py-5 sm:flex-row sm:items-center"
    >
      <div className="flex items-center gap-3.5">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-cyan-600/25 bg-gradient-to-tr from-violet-600/15 to-cyan-500/15 text-cyan-700 dark:border-cyan-400/25 dark:from-violet-600/25 dark:to-cyan-500/25 dark:text-cyan-300">
          <Share2 className="h-4 w-4" aria-hidden="true" />
        </div>
        <div>
          <p className="font-display text-sm font-semibold text-slate-900 dark:text-white">
            {PLATFORM_NAME} · {t.share.title}
          </p>
          <p className="text-xs text-slate-600 dark:text-slate-400">{t.share.subtitle}</p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2.5">
        <motion.a
          whileHover={reducedMotion ? undefined : { y: -2 }}
          transition={{ duration: 0.15 }}
          href={linkedInHref}
          target="_blank"
          rel="noopener noreferrer"
          data-magnetic
          aria-label={`LinkedIn`}
          className="inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-[#0A66C2]/30 bg-[#0A66C2]/10 px-4 py-2 text-xs font-semibold text-[#0A66C2] transition hover:bg-[#0A66C2]/20 dark:border-white/10 dark:bg-[#0A66C2]/20 dark:text-slate-100 dark:hover:border-[#0A66C2]/70 dark:hover:bg-[#0A66C2]/35 dark:hover:text-white whitespace-nowrap shrink-0"
        >
          <LinkedInIcon />
          <span>LinkedIn</span>
        </motion.a>

        <motion.a
          whileHover={reducedMotion ? undefined : { y: -2 }}
          transition={{ duration: 0.15 }}
          href={twitterHref}
          target="_blank"
          rel="noopener noreferrer"
          data-magnetic
          aria-label={`Twitter`}
          className="inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 transition hover:border-cyan-600/50 hover:bg-cyan-50 dark:border-white/10 dark:bg-white/5 dark:text-slate-100 dark:hover:border-cyan-400/50 dark:hover:bg-cyan-400/10 dark:hover:text-white whitespace-nowrap shrink-0"
        >
          <TwitterIcon />
          <span>Twitter</span>
        </motion.a>

        <button
          type="button"
          onClick={handleCopyLink}
          data-magnetic
          aria-label={t.share.copyLink}
          className="inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition hover:border-violet-500/50 hover:bg-violet-50 dark:border-white/10 dark:bg-white/5 dark:text-slate-300 dark:hover:border-violet-400/50 dark:hover:bg-violet-500/15 dark:hover:text-white whitespace-nowrap shrink-0"
        >
          {copied ? (
            <>
              <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
              <span className="text-emerald-700 dark:text-emerald-300">{t.share.copied}</span>
            </>
          ) : (
            <>
              <Link2 className="h-3.5 w-3.5 text-cyan-700 dark:text-cyan-300" aria-hidden="true" />
              <span>{t.share.copyLink}</span>
            </>
          )}
        </button>
      </div>
    </motion.aside>
  );
}
