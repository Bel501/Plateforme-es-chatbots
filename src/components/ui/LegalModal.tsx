import { AnimatePresence, motion } from 'motion/react';
import { FileText, ShieldCheck, Server, X } from 'lucide-react';
import { PLATFORM_NAME, CONTACT_EMAIL } from '../../config/platform';
import { useLanguage } from '../../contexts/LanguageContext';

export type LegalTab = 'privacy' | 'terms' | 'gdpr';

interface LegalModalProps {
  isOpen: boolean;
  activeTab: LegalTab;
  onChangeTab: (tab: LegalTab) => void;
  onClose: () => void;
}

export default function LegalModal({
  isOpen,
  activeTab,
  onChangeTab,
  onClose,
}: LegalModalProps) {
  const { lang, t } = useLanguage();

  const sections: Record<LegalTab, Array<{ heading: string; body: string }>> =
    lang === 'ar'
      ? {
          privacy: [
            {
              heading: '1. جمع البيانات واستخدامها',
              body: `تجمع منصة ${PLATFORM_NAME} فقط البيانات الضرورية لتشغيل حسابك (الاسم، البريد المهني، مستندات قاعدة المعرفة وسجلات المحادثات) ولا تبيع بياناتك لأي طرف ثالث.`,
            },
            {
              heading: '2. عزل النماذج',
              body: 'لا تُستخدم محادثات عملائك ولا مستندات RAG الخاصة بك أبداً في تدريب نماذج الذكاء الاصطناعي العامة.',
            },
            {
              heading: '3. حقوقك',
              body: `يمكنك طلب تصدير بياناتك أو تعديلها أو حذفها بالكامل في أي وقت عبر مراسلة ${CONTACT_EMAIL}.`,
            },
          ],
          terms: [
            {
              heading: '1. نطاق الخدمة',
              body: `تتيح ${PLATFORM_NAME} استوديو مرئي وواجهة برمجة REST لتطوير ونشر المساعدات الذكية عبر القنوات الرقمية.`,
            },
            {
              heading: '2. الفوترة والباقات',
              body: 'تشمل التجربة المجانية 14 يوماً. تتجدد الاشتراكات المدفوعة شهرياً أو سنوياً مع إمكانية الإلغاء في أي وقت من إعدادات الاستوديو.',
            },
            {
              heading: '3. الاستخدام المسؤول',
              body: 'يلتزم العميل بعدم استخدام الوكلاء في إرسال رسائل غير مرغوب فيها أو محتوى يخالف القوانين المعمول بها.',
            },
          ],
          gdpr: [
            {
              heading: '1. الاستضافة الأوروبية وتشفير البيانات',
              body: 'يتم تشفير كافة البيانات أثناء النقل (TLS 1.3) وأثناء التخزين (AES-256) داخل مراكز بيانات أوروبية متوافقة مع GDPR.',
            },
            {
              heading: '2. الصلاحيات والتحكم في الوصول',
              body: 'تدعم المنصة عزل مساحات العمل وصلاحيات الأدوار (RBAC) وتسجيل الدخول الموحد SSO SAML لباقات المؤسسات.',
            },
          ],
        }
      : lang === 'en'
        ? {
            privacy: [
              {
                heading: '1. Data Collection & Purpose',
                body: `${PLATFORM_NAME} collects only the data strictly required to operate your workspace (account email, workspace configuration, RAG knowledge documents, and conversation logs).`,
              },
              {
                heading: '2. Strict Model Isolation',
                body: 'Your customer conversations and uploaded knowledge documents are never used to train public or shared foundation models.',
              },
              {
                heading: '3. Data Subject Rights',
                body: `You may request data export, rectification, or full deletion at any time by contacting ${CONTACT_EMAIL}.`,
              },
            ],
            terms: [
              {
                heading: '1. Service Scope',
                body: `${PLATFORM_NAME} provides a visual no-code studio, vector RAG indexing, and REST/Webhook APIs for building omnichannel AI assistants.`,
              },
              {
                heading: '2. Subscriptions & Quotas',
                body: 'The 14-day trial includes 5,000 free messages. Paid plans (Starter, Pro, Enterprise) are billed monthly or annually and can be managed from the Billing panel.',
              },
              {
                heading: '3. Acceptable Use',
                body: 'Customers agree not to deploy agents for unlawful scraping, spam, or unauthorized automated outreach.',
              },
            ],
            gdpr: [
              {
                heading: '1. EU Hosting & Encryption',
                body: 'All payloads are encrypted in transit (TLS 1.3) and at rest (AES-256) with European data residency options and strict tenant isolation.',
              },
              {
                heading: '2. RBAC, SAML SSO & Auditability',
                body: 'Workspaces enforce role-based access control (Owner, Admin, Editor, Viewer), hashed API keys (SHA-256), and HMAC-SHA256 webhook verification.',
              },
            ],
          }
        : {
            privacy: [
              {
                heading: '1. Collecte et finalité des données',
                body: `${PLATFORM_NAME} collecte uniquement les informations nécessaires au fonctionnement de votre espace (email professionnel, configuration des agents, base documentaire RAG et historique des conversations).`,
              },
              {
                heading: '2. Zéro ré-entraînement public',
                body: 'Vos documents importés et échanges clients restent strictement isolés et ne sont jamais utilisés pour entraîner des modèles d’IA publics.',
              },
              {
                heading: '3. Vos droits (accès, export, suppression)',
                body: `Conformément au RGPD, vous pouvez exporter ou supprimer l’intégralité de vos données à tout moment ou contacter notre DPO à ${CONTACT_EMAIL}.`,
              },
            ],
            terms: [
              {
                heading: '1. Objet du service',
                body: `${PLATFORM_NAME} fournit un studio no-code, un moteur d’indexation RAG vectorielle et des API REST/Webhooks pour déployer des assistants IA multicanaux.`,
              },
              {
                heading: '2. Essai gratuit, abonnements et résiliation',
                body: 'L’essai gratuit dure 14 jours sans engagement. Les abonnements Starter, Pro et Enterprise sont facturés mensuellement ou annuellement et résiliables à tout moment depuis le Studio.',
              },
              {
                heading: '3. Engagements et usage conforme',
                body: 'Le client s’engage à respecter les réglementations applicables (RGPD, consentement messagerie WhatsApp/Messenger) lors du déploiement de ses assistants.',
              },
            ],
            gdpr: [
              {
                heading: '1. Hébergement européen & chiffrement AES-256',
                body: 'Toutes les communications sont chiffrées en transit (TLS 1.3) et au repos (AES-256), avec cloisonnement strict par espace de travail.',
              },
              {
                heading: '2. Contrôle d’accès RBAC, SSO SAML & Signatures HMAC',
                body: 'Chaque espace applique des rôles granulaires (Owner, Admin, Editor, Viewer), le hachage SHA-256 des clés API et la vérification HMAC-SHA256 des webhooks.',
              },
            ],
          };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="fixed inset-0 z-[85] flex items-center justify-center bg-slate-900/60 p-4 dark:bg-black/80"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
        >
          <motion.div
            initial={{ scale: 0.96, opacity: 0, y: 12 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            exit={{ scale: 0.96, opacity: 0, y: 8 }}
            className="glass-card relative flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4 dark:border-white/10">
              <div>
                <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                  {PLATFORM_NAME} — {t.legal.tabs[activeTab]}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">{t.legal.updatedAt}</p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label={t.legal.close}
                className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-200/70 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/10 dark:hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex flex-wrap gap-2 border-b border-slate-200 bg-slate-100/60 px-6 py-3 dark:border-white/10 dark:bg-white/[0.02]">
              {(
                [
                  { id: 'privacy', label: t.legal.tabs.privacy, icon: ShieldCheck },
                  { id: 'terms', label: t.legal.tabs.terms, icon: FileText },
                  { id: 'gdpr', label: t.legal.tabs.gdpr, icon: Server },
                ] as const
              ).map((tab) => {
                const Icon = tab.icon;
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => onChangeTab(tab.id)}
                    className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                      active
                        ? 'bg-violet-600 text-white'
                        : 'text-slate-600 hover:bg-slate-200/70 dark:text-slate-300 dark:hover:bg-white/10'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="space-y-5 overflow-y-auto p-6">
              {sections[activeTab].map((sec) => (
                <div key={sec.heading}>
                  <h4 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                    {sec.heading}
                  </h4>
                  <p className="mt-1.5 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                    {sec.body}
                  </p>
                </div>
              ))}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
