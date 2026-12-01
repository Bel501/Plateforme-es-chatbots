import { useState, type FormEvent } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { CheckCircle2, Loader2, X } from 'lucide-react';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { PLATFORM_NAME } from '../../config/platform';
import { useLanguage } from '../../contexts/LanguageContext';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';

export type ModalMode = 'trial' | 'demo';

interface TrialModalProps {
  isOpen: boolean;
  mode: ModalMode;
  onClose: () => void;
  onOpenStudio?: () => void;
}

export default function TrialModal({ isOpen, mode, onClose, onOpenStudio }: TrialModalProps) {
  const { lang, t } = useLanguage();
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [email, setEmail] = useState('');
  const [company, setCompany] = useState('');
  const [error, setError] = useState('');
  const [deliveryStatus, setDeliveryStatus] = useState<'sent' | 'queued' | 'error'>('queued');

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const cleanEmail = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setError(t.modal.invalidEmail);
      return;
    }

    setError('');
    setSubmitting(true);

    try {
      const apiRes = await fetch('/api/leads', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: cleanEmail,
          company: company.trim(),
          mode,
          locale: lang,
        }),
      });
      const apiJson = (await apiRes.json()) as {
        emailDeliveryStatus?: 'sent' | 'recorded_no_smtp' | 'failed';
        error?: string;
      };

      const mappedStatus: 'sent' | 'queued' | 'error' =
        apiJson.emailDeliveryStatus === 'sent'
          ? 'sent'
          : apiJson.emailDeliveryStatus === 'failed'
            ? 'error'
            : 'queued';

      setDeliveryStatus(mappedStatus);

      const leadId = `lead_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
      const path = `leads/${leadId}`;
      try {
        await setDoc(doc(db, 'leads', leadId), {
          email: cleanEmail,
          company: company.trim().slice(0, 160),
          mode,
          language: lang,
          emailDeliveryStatus: mappedStatus,
          createdAt: serverTimestamp(),
        });
      } catch (fsErr) {
        handleFirestoreError(fsErr, OperationType.CREATE, path);
      }

      setSubmitted(true);
    } catch {
      setError('Impossible d’enregistrer votre demande pour le moment.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetAndClose = () => {
    setSubmitted(false);
    setEmail('');
    setCompany('');
    setError('');
    onClose();
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-900/55 p-4 dark:bg-black/80"
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) handleResetAndClose();
          }}
        >
          <motion.div
            initial={{ scale: 0.95, opacity: 0, y: 12 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            exit={{ scale: 0.96, opacity: 0, y: 8 }}
            transition={{ duration: 0.2 }}
            className="glass-card relative w-full max-w-md rounded-2xl p-6 sm:p-8"
          >
            <button
              type="button"
              onClick={handleResetAndClose}
              aria-label={t.legal.close}
              className="absolute right-4 top-4 flex h-10 w-10 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-200/70 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/10 dark:hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>

            {!submitted ? (
              <>
                <p className="text-xs font-semibold text-cyan-700 dark:text-cyan-400">
                  {mode === 'demo' ? t.modal.demoEyebrow : t.modal.trialEyebrow}
                </p>

                <h3
                  id="modal-title"
                  className="mt-2 font-display text-2xl font-bold text-slate-900 dark:text-white"
                >
                  {mode === 'demo' ? `${PLATFORM_NAME} — ${t.modal.demoTitle}` : t.modal.trialTitle}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                  {mode === 'demo' ? t.modal.demoDesc : t.modal.trialDesc}
                </p>

                <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
                  <div>
                    <label
                      htmlFor="work-email"
                      className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                    >
                      {t.modal.emailLabel}
                    </label>
                    <input
                      id="work-email"
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="vous@entreprise.com"
                      className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-cyan-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950/90 dark:text-white dark:placeholder:text-slate-500 dark:focus:border-cyan-400"
                    />
                    {error && (
                      <p className="mt-1.5 text-xs text-rose-600 dark:text-rose-400" role="alert">
                        {error}
                      </p>
                    )}
                  </div>
                  <div>
                    <label
                      htmlFor="company-name"
                      className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                    >
                      {t.modal.companyLabel}
                    </label>
                    <input
                      id="company-name"
                      type="text"
                      value={company}
                      onChange={(e) => setCompany(e.target.value)}
                      placeholder={t.modal.companyPlaceholder}
                      className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-cyan-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950/90 dark:text-white dark:placeholder:text-slate-500 dark:focus:border-cyan-400"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 via-blue-600 to-cyan-500 py-3.5 text-sm font-semibold text-white shadow-lg shadow-violet-600/25 transition hover:brightness-110 disabled:opacity-50"
                  >
                    {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                    <span>
                      {submitting
                        ? t.modal.submitting
                        : mode === 'demo'
                          ? t.modal.submitDemo
                          : t.modal.submitTrial}
                    </span>
                  </button>
                </form>
              </>
            ) : (
              <div className="py-6 text-center">
                <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-600 dark:text-emerald-400" />
                <h4 className="mt-4 font-display text-xl font-bold text-slate-900 dark:text-white">
                  {t.modal.successTitle}
                </h4>
                <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
                  {t.modal.successDesc}{' '}
                  <span className="font-semibold text-cyan-700 dark:text-cyan-300">{email}</span>.
                </p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  {deliveryStatus === 'sent' ? t.modal.emailDelivered : t.modal.emailQueued}
                </p>

                <div className="mt-6 flex flex-wrap justify-center gap-3">
                  {onOpenStudio && (
                    <button
                      type="button"
                      onClick={() => {
                        handleResetAndClose();
                        onOpenStudio();
                      }}
                      className="rounded-xl bg-gradient-to-r from-violet-600 to-cyan-500 px-5 py-2.5 text-sm font-semibold text-white"
                    >
                      {t.modal.openStudioNow}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleResetAndClose}
                    className="rounded-xl border border-slate-300 px-5 py-2.5 text-sm font-medium text-slate-900 transition hover:bg-slate-100 dark:border-slate-700 dark:text-white dark:hover:bg-white/5"
                  >
                    {t.modal.backToSite}
                  </button>
                </div>
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
