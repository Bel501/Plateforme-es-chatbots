export type AppLanguage = 'fr' | 'ar' | 'en';

export interface SiteTranslations {
  nav: {
    features: string;
    howItWorks: string;
    demo: string;
    developers: string;
    pricing: string;
    studio: string;
    freeTrial: string;
    openStudio: string;
    openMenu: string;
    closeMenu: string;
  };
  hero: {
    eyebrow: string;
    titleStart: string;
    titleHighlight: string;
    titleEnd: string;
    subtitle: string;
    ctaPrimary: string;
    ctaDemo: string;
    meta1: string;
    meta2: string;
    meta3: string;
  };
  logos: {
    heading: string;
  };
  features: {
    eyebrow: string;
    title: string;
    subtitle: string;
    items: Array<{ kicker: string; title: string; desc: string }>;
  };
  howItWorks: {
    eyebrow: string;
    titleStart: string;
    titleHighlight: string;
    steps: Array<{ num: string; title: string; subtitle: string; desc: string }>;
  };
  demo: {
    eyebrow: string;
    title: string;
    subtitle: string;
    activeChannel: string;
    initialBotMessage: string;
    initialMeta: string;
    typing: string;
    placeholder: string;
    send: string;
    resetTitle: string;
    quickPrompts: string[];
    poweredBy: string;
  };
  useCases: {
    eyebrow: string;
    title: string;
    items: Array<{
      id: 'support' | 'ecommerce' | 'hr' | 'health';
      label: string;
      metric: string;
      title: string;
      desc: string;
      bullets: string[];
    }>;
  };
  developers: {
    eyebrow: string;
    title: string;
    subtitle: string;
    bullets: string[];
    copy: string;
    copied: string;
  };
  pricing: {
    eyebrow: string;
    title: string;
    monthly: string;
    annual: string;
    recommended: string;
    perMonth: string;
    currency: string;
    paymentNote: string;
    contactTeam: string;
    startTrial: string;
    plans: Array<{
      name: string;
      desc: string;
      monthly: number;
      yearly: number;
      features: string[];
      highlighted: boolean;
    }>;
  };
  testimonials: {
    items: Array<{ quote: string; author: string; role: string }>;
    prev: string;
    next: string;
  };
  faq: {
    eyebrow: string;
    title: string;
    items: Array<{ q: string; a: string }>;
  };
  finalCta: {
    titleStart: string;
    subtitle: string;
    ctaTrial: string;
    ctaDemo: string;
  };
  footer: {
    tagline: string;
    product: string;
    visualBuilder: string;
    workflow: string;
    interactiveDemo: string;
    transparentPricing: string;
    developers: string;
    restDocs: string;
    sdks: string;
    useCases: string;
    securityFaq: string;
    compliance: string;
    euHosting: string;
    encryption: string;
    privacy: string;
    terms: string;
    studioAccess: string;
    rights: string;
  };
  share: {
    title: string;
    subtitle: string;
    copyLink: string;
    copied: string;
  };
  theme: {
    light: string;
    dark: string;
    toLight: string;
    toDark: string;
  };
  modal: {
    demoEyebrow: string;
    trialEyebrow: string;
    demoTitle: string;
    trialTitle: string;
    demoDesc: string;
    trialDesc: string;
    emailLabel: string;
    companyLabel: string;
    companyPlaceholder: string;
    submitDemo: string;
    submitTrial: string;
    submitting: string;
    successTitle: string;
    successDesc: string;
    emailDelivered: string;
    emailQueued: string;
    backToSite: string;
    openStudioNow: string;
    invalidEmail: string;
  };
  legal: {
    close: string;
    tabs: {
      privacy: string;
      terms: string;
      gdpr: string;
    };
    updatedAt: string;
  };
}

export const TRANSLATIONS: Record<AppLanguage, SiteTranslations> = {
  fr: {
    nav: {
      features: 'Fonctionnalités',
      howItWorks: 'Méthode',
      demo: 'Démo',
      developers: 'Développeurs',
      pricing: 'Tarifs',
      studio: 'Studio',
      freeTrial: 'Essai gratuit',
      openStudio: 'Ouvrir le Studio',
      openMenu: 'Ouvrir le menu',
      closeMenu: 'Fermer le menu',
    },
    hero: {
      eyebrow: 'STUDIO NO-CODE · API REST & SDK · FRANÇAIS, ARABE, ANGLAIS',
      titleStart: 'Des assistants IA qui ',
      titleHighlight: 'comprennent vraiment',
      titleEnd: ' vos clients.',
      subtitle:
        'réunit un éditeur visuel drag-and-drop et une API développeur pour concevoir, entraîner et déployer des chatbots multilingues sur WhatsApp, Slack, Web et Messenger en moins de 10 minutes.',
      ctaPrimary: 'Démarrer l’essai gratuit',
      ctaDemo: 'Voir la démo',
      meta1: 'Sans carte bancaire',
      meta2: '5 000 messages offerts',
      meta3: 'Latence moyenne < 220 ms',
    },
    logos: {
      heading: 'DÉPLOYÉ PAR PLUS DE 1 400 ÉQUIPES PRODUIT ET SUPPORT',
    },
    features: {
      eyebrow: 'CAPACITÉS PLATEFORME',
      title: 'Tout ce qu’il faut pour automatiser sans déshumaniser.',
      subtitle: 'Une architecture conçue à la fois pour les équipes opérationnelles et les développeurs exigeants.',
      items: [
        {
          kicker: '01 · Studio No-Code',
          title: 'Constructeur visuel drag-and-drop',
          desc: 'Orchestrez des arbres conversationnels complexes avec variables dynamiques, branchements conditionnels et appels webhook sans écrire une ligne de code.',
        },
        {
          kicker: '02 · Français · العربية · English',
          title: 'NLP multilingue natif (FR, AR, EN)',
          desc: 'Compréhension fine du français, de l’arabe standard et des dialectes avec détection automatique de langue et bascule RTL instantanée.',
        },
        {
          kicker: '03 · WhatsApp · Slack · Messenger · Telegram',
          title: 'Intégrations multicanaux unifiées',
          desc: 'Connectez WhatsApp Business, Slack, Messenger, Telegram et votre widget Web sur une seule boîte de réception synchronisée.',
        },
        {
          kicker: '04 · Indexation vectorielle',
          title: 'Base de connaissances RAG vérifiée',
          desc: 'Importez vos PDF, URLs, pages Notion et fiches produits. Votre assistant répond uniquement à partir de vos sources certifiées.',
        },
        {
          kicker: '05 · Pilotage temps réel',
          title: 'Analytics & transfert humain fluide',
          desc: 'Suivez le taux de résolution, le CSAT et les économies générées, avec escalade vers vos conseillers dès qu’une nuance humaine est requise.',
        },
      ],
    },
    howItWorks: {
      eyebrow: 'MÉTHODE EN 3 ÉTAPES',
      titleStart: 'De l’idée à la production en ',
      titleHighlight: '3 étapes',
      steps: [
        {
          num: '01',
          title: 'Concevoir',
          subtitle: 'Éditeur visuel ou schéma JSON',
          desc: 'Dessinez vos scénarios conversationnels par glisser-déposer ou démarrez depuis un modèle métier prêt à l’emploi pour le support, la vente ou la prise de rendez-vous.',
        },
        {
          num: '02',
          title: 'Entraîner',
          subtitle: 'Indexation vectorielle RAG',
          desc: 'Connectez vos PDF, URLs, pages Notion et catalogues produits. Le moteur ajuste le ton de marque et valide les réponses en français, arabe et anglais.',
        },
        {
          num: '03',
          title: 'Déployer',
          subtitle: 'API Edge & canaux instantanés',
          desc: 'Publiez votre widget Web ou connectez WhatsApp, Slack, Messenger et Telegram en un clic, puis pilotez vos taux de résolution en direct.',
        },
      ],
    },
    demo: {
      eyebrow: 'DÉMO INTERACTIVE EN DIRECT',
      title: 'Testez l’agent IA directement ici',
      subtitle: 'Connecté à notre moteur IA serveur en temps réel. Posez une question en français, arabe ou anglais.',
      activeChannel: 'Canal actif',
      initialBotMessage:
        'Bonjour ! Je suis l’assistant IA en direct. Testez-moi sur nos intégrations WhatsApp, notre RAG vectoriel, nos tarifs ou en arabe.',
      initialMeta: 'FR · Web Widget · Moteur IA prêt',
      typing: 'L’assistant interroge le moteur IA…',
      placeholder: 'Écrivez votre message (FR, AR, EN)…',
      send: 'Envoyer',
      resetTitle: 'Réinitialiser la conversation',
      quickPrompts: [
        'Comment intégrer WhatsApp ?',
        'ما هي اللغات المدعومة؟',
        'Quels sont vos tarifs API ?',
        'Conformité RGPD et hébergement ?',
      ],
      poweredBy: 'Propulsé par le moteur IA serveur',
    },
    useCases: {
      eyebrow: 'CAS D’USAGE MÉTIERS',
      title: 'Conçu pour chaque secteur exigeant.',
      items: [
        {
          id: 'support',
          label: 'Support Client',
          metric: '-68 % de tickets niveau 1 en 60 jours',
          title: 'Résolution instantanée 24/7 avec transfert intelligent',
          desc: 'Traitez automatiquement les demandes récurrentes (suivi de dossier, facturation, réinitialisation) et escaladez les cas sensibles vers vos conseillers avec résumé complet.',
          bullets: [
            'Temps de réponse inférieur à 1 seconde',
            'Détection d’urgence et d’intention multilingue',
            'Synchronisation CRM bidirectionnelle en temps réel',
          ],
        },
        {
          id: 'ecommerce',
          label: 'E-Commerce',
          metric: '+24 % de panier moyen constaté',
          title: 'Conseiller d’achat IA sur WhatsApp et Web',
          desc: 'Recommandez les bons produits selon le besoin exprimé, gérez les retours et relancez les paniers abandonnés avec des liens de paiement directs.',
          bullets: [
            'Connecteurs natifs Shopify et WooCommerce',
            'Suivi de colis automatisé par numéro de commande',
            'Vente conversationnelle en français, arabe et anglais',
          ],
        },
        {
          id: 'hr',
          label: 'Ressources Humaines',
          metric: '12 h économisées par semaine et par équipe',
          title: 'Assistant interne connecté sur Slack et Teams',
          desc: 'Répondez instantanément aux questions des collaborateurs sur les congés, la mutuelle ou les notes internes, et fluidifiez l’intégration des nouveaux arrivants.',
          bullets: [
            'Indexation sécurisée Notion, Confluence et Drive',
            'Pré-qualification conversationnelle des candidats',
            'Contrôle d’accès SSO SAML par département',
          ],
        },
        {
          id: 'health',
          label: 'Santé & Cliniques',
          metric: '-45 % d’appels manqués au secrétariat',
          title: 'Prise de rendez-vous et orientation multilingue',
          desc: 'Permettez aux patients de planifier, déplacer ou préparer leur consultation 24/7 par message, dans leur langue maternelle, avec hébergement sécurisé.',
          bullets: [
            'Rappels de rendez-vous automatiques sur WhatsApp',
            'Chiffrement de bout en bout AES-256',
            'Aucun ré-entraînement sur les échanges patients',
          ],
        },
      ],
    },
    developers: {
      eyebrow: 'API-FIRST & WEBHOOKS',
      title: 'Conçu pour les développeurs qui exigent le contrôle total.',
      subtitle:
        'Intégrez nos agents directement dans vos backends via API REST (/api/v1/agents/chat), SDK typés, webhooks signés HMAC-SHA256 et clés gérées dans le Studio.',
      bullets: [
        'Latence Edge mondiale inférieure à 220 ms',
        'API REST OpenAPI 3.1 et SDK TypeScript / Python',
        'Webhooks HMAC-SHA256 et export temps réel',
      ],
      copy: 'Copier',
      copied: 'Copié',
    },
    pricing: {
      eyebrow: 'TARIFS EN DINARS TUNISIENS',
      title: 'Des tarifs simples, pensés pour la Tunisie',
      monthly: 'Mensuel',
      annual: 'Annuel · -20 %',
      recommended: 'Recommandé',
      perMonth: '/ mois',
      currency: 'DT',
      paymentNote:
        'Paiement simple en Dinars Tunisiens (sans carte internationale) : D17, Flouci, e-Dinar, carte CIB ou virement bancaire local.',
      contactTeam: 'Contacter l’équipe',
      startTrial: 'Démarrer l’essai gratuit',
      plans: [
        {
          name: 'Starter',
          desc: 'Idéal pour lancer un premier assistant sur votre site ou boutique.',
          monthly: 19,
          yearly: 15,
          features: [
            '10 000 messages / mois',
            '2 agents IA actifs',
            'Widget Web + Telegram',
            'Français, Arabe & Derja tunisienne',
            'Base de connaissances (50 Mo)',
          ],
          highlighted: false,
        },
        {
          name: 'Pro',
          desc: 'Pour les PME, boutiques e-commerce et startups en croissance.',
          monthly: 49,
          yearly: 39,
          features: [
            '100 000 messages / mois',
            'Agents illimités & API complète',
            'WhatsApp, Slack, Messenger',
            'Analytics avancés & export CSV',
            'Paiement D17, Flouci, CIB ou facture locale',
          ],
          highlighted: true,
        },
        {
          name: 'Enterprise',
          desc: 'Infrastructure dédiée, SLA et facturation entreprise tunisienne.',
          monthly: 149,
          yearly: 119,
          features: [
            'Volume sur mesure + Edge dédié',
            'SSO SAML & RBAC granulaire',
            'Hébergement isolé / On-Premise',
            'Account Manager & SLA 99,99 %',
            'Virement bancaire & bon de commande (TTC)',
          ],
          highlighted: false,
        },
      ],
    },
    testimonials: {
      prev: 'Témoignage précédent',
      next: 'Témoignage suivant',
      items: [
        {
          quote:
            'En trois semaines, notre assistant WhatsApp a absorbé 71 % des demandes SAV en français et en arabe, tout en maintenant une note de satisfaction de 4,8 / 5.',
          author: 'Amira Ben Salah',
          role: 'Directrice Expérience Client, NovaRetail',
        },
        {
          quote:
            'Le SDK TypeScript et l’API RAG sont d’une propreté exemplaire. Nous avons indexé notre catalogue de 18 000 références en une après-midi.',
          author: 'Lucas Moreau',
          role: 'VP Engineering, FinPulse',
        },
        {
          quote:
            'Nos équipes RH économisent plus de 12 heures chaque semaine sur Slack. Les nouveaux collaborateurs obtiennent des réponses sourcées instantanément.',
          author: 'Yasmine El Idrissi',
          role: 'Head of People, Kinetix RH',
        },
      ],
    },
    faq: {
      eyebrow: 'QUESTIONS FRÉQUENTES',
      title: 'Tout savoir avant de commencer',
      items: [
        {
          q: 'Faut-il savoir coder pour créer un chatbot performant ?',
          a: 'Non. Le constructeur visuel drag-and-drop du Studio vous permet de créer des flux complets et de connecter votre base documentaire en quelques minutes. L’API REST reste disponible pour les équipes techniques.',
        },
        {
          q: 'Comment fonctionne la prise en charge du français et de l’arabe ?',
          a: 'Notre pipeline NLP détecte automatiquement la langue de l’utilisateur (français, arabe standard, dialectes ou anglais) et adapte l’orientation d’affichage (LTR/RTL) sans configuration manuelle.',
        },
        {
          q: 'Mes données d’entreprise servent-elles à entraîner des modèles publics ?',
          a: 'Jamais. Vos documents et conversations restent strictement isolés dans votre espace chiffré (AES-256) hébergé en Europe, en conformité totale avec le RGPD.',
        },
        {
          q: 'Puis-je transférer une conversation vers un agent humain ?',
          a: 'Oui. Dès que l’utilisateur le demande ou que le score de confiance baisse, le chatbot transfère l’historique résumé vers la boîte de réception unifiée et Slack.',
        },
      ],
    },
    finalCta: {
      titleStart: 'Prêt à transformer votre relation client avec',
      subtitle: 'Créez votre premier assistant IA en quelques minutes et mesurez l’impact dès les premières conversations.',
      ctaTrial: 'Commencer gratuitement',
      ctaDemo: 'Planifier une démo',
    },
    footer: {
      tagline:
        'Plateforme hybride no-code et API pour concevoir, entraîner et déployer des assistants IA multilingues à grande échelle.',
      product: 'Produit',
      visualBuilder: 'Constructeur visuel',
      workflow: 'Workflow en 3 étapes',
      interactiveDemo: 'Démo interactive',
      transparentPricing: 'Tarifs transparents',
      developers: 'Développeurs',
      restDocs: 'Documentation API REST',
      sdks: 'SDK TypeScript & Python',
      useCases: 'Cas d’usage métiers',
      securityFaq: 'Sécurité & FAQ',
      compliance: 'Conformité & Légal',
      euHosting: 'Hébergement UE & RGPD',
      encryption: 'Chiffrement AES-256 & TLS 1.3',
      privacy: 'Politique de confidentialité',
      terms: 'Conditions générales d’utilisation',
      studioAccess: 'Accéder au Studio No-Code',
      rights: 'Tous droits réservés.',
    },
    share: {
      title: 'Partager avec votre réseau',
      subtitle: 'Faites découvrir notre studio no-code et notre API conversationnelle.',
      copyLink: 'Copier le lien',
      copied: 'Lien copié',
    },
    theme: {
      light: 'Clair',
      dark: 'Sombre',
      toLight: 'Mode clair',
      toDark: 'Mode sombre',
    },
    modal: {
      demoEyebrow: 'Démo personnalisée · 15 min',
      trialEyebrow: 'Essai gratuit · 14 jours sans carte',
      demoTitle: 'Découvrir en direct',
      trialTitle: 'Créer votre premier assistant IA',
      demoDesc: 'Un ingénieur solutions vous présente le constructeur visuel, le RAG multilingue et l’API.',
      trialDesc: 'Accès immédiat au studio no-code, à l’API et à 5 000 messages offerts.',
      emailLabel: 'Email professionnel *',
      companyLabel: 'Entreprise ou projet',
      companyPlaceholder: 'Nom de votre équipe',
      submitDemo: 'Réserver ma démo',
      submitTrial: 'Lancer mon espace gratuit',
      submitting: 'Enregistrement en cours…',
      successTitle: 'Demande enregistrée',
      successDesc: 'Votre demande a été sauvegardée pour',
      emailDelivered: 'Un email de confirmation vient d’être envoyé.',
      emailQueued: 'Votre accès Studio est prêt dès maintenant.',
      backToSite: 'Retour au site',
      openStudioNow: 'Ouvrir le Studio',
      invalidEmail: 'Veuillez saisir une adresse email professionnelle valide.',
    },
    legal: {
      close: 'Fermer',
      tabs: {
        privacy: 'Politique de confidentialité',
        terms: 'Conditions générales (CGU)',
        gdpr: 'RGPD & Hébergement UE',
      },
      updatedAt: 'Dernière mise à jour : Mars 2026',
    },
  },
  ar: {
    nav: {
      features: 'المميزات',
      howItWorks: 'آلية العمل',
      demo: 'تجربة مباشرة',
      developers: 'المطورون',
      pricing: 'الأسعار',
      studio: 'الاستوديو',
      freeTrial: 'تجربة مجانية',
      openStudio: 'فتح الاستوديو',
      openMenu: 'فتح القائمة',
      closeMenu: 'إغلاق القائمة',
    },
    hero: {
      eyebrow: 'استوديو بدون كود · واجهة برمجة REST · العربية والفرنسية والإنجليزية',
      titleStart: 'مساعدات ذكاء اصطناعي ',
      titleHighlight: 'تفهم عملاءك حقاً',
      titleEnd: '.',
      subtitle:
        'تجمع بين محرر مرئي بالسحب والإفلات وواجهة برمجة متكاملة للمطورين لتصميم وتدريب ونشر روبوتات محادثة متعددة اللغات على واتساب وسلاك والويب في أقل من 10 دقائق.',
      ctaPrimary: 'ابدأ التجربة المجانية',
      ctaDemo: 'جرّب المساعد الآن',
      meta1: 'بدون بطاقة ائتمان',
      meta2: '5,000 رسالة مجانية',
      meta3: 'زمن استجابة < 220 مللي ثانية',
    },
    logos: {
      heading: 'تعتمد عليها أكثر من 1,400 فريق منتج ودعم عملاء',
    },
    features: {
      eyebrow: 'قدرات المنصة',
      title: 'كل ما تحتاجه للأتمتة دون فقدان اللمسة الإنسانية.',
      subtitle: 'بنية تقنية مصممة لفرق العمليات والمطورين المحترفين على حد سواء.',
      items: [
        {
          kicker: '01 · استوديو بدون كود',
          title: 'محرر تدفقات مرئي بالسحب والإفلات',
          desc: 'صمّم مسارات محادثة متقدمة مع متغيرات ديناميكية وشروط ذكية وطلبات Webhook دون كتابة سطر كود واحد.',
        },
        {
          kicker: '02 · العربية · Français · English',
          title: 'فهم لغوي متعدد اللغات أصلي',
          desc: 'دعم دقيق للغة العربية الفصحى واللهجات المحلية والفرنسية والإنجليزية مع كشف تلقائي للغة ودعم كامل للاتجاه من اليمين إلى اليسار.',
        },
        {
          kicker: '03 · واتساب · سلاك · ماسنجر · تيليجرام',
          title: 'تكاملات موحدة متعددة القنوات',
          desc: 'اربط واتساب للأعمال وسلاك وماسنجر وتيليجرام وأداة الويب في صندوق وارد موحد ومتزامن.',
        },
        {
          kicker: '04 · فهرسة دلالية RAG',
          title: 'قاعدة معرفة موثقة ومحمية',
          desc: 'ارفع ملفات PDF والروابط ومستندات Notion، وسيجيب المساعد بالاعتماد على مصادرك المعتمدة فقط.',
        },
        {
          kicker: '05 · تحليلات فورية',
          title: 'إحصائيات دقيقة وتحويل سلس للبشر',
          desc: 'تابع معدل الحل ورضا العملاء مع تصعيد تلقائي للمحادثة إلى فريقك البشري عند الحاجة.',
        },
      ],
    },
    howItWorks: {
      eyebrow: 'منهجية من 3 خطوات',
      titleStart: 'من الفكرة إلى الإنتاج في ',
      titleHighlight: '3 خطوات',
      steps: [
        {
          num: '01',
          title: 'صمّم',
          subtitle: 'محرر مرئي أو JSON',
          desc: 'ارسم سيناريوهات المحادثة بالسحب والإفلات أو ابدأ من قوالب جاهزة للدعم والمبيعات وحجز المواعيد.',
        },
        {
          num: '02',
          title: 'درّب',
          subtitle: 'فهرسة دلالية RAG',
          desc: 'اربط ملفات PDF والروابط وكتالوجات المنتجات ليضبط المحرك نبرة العلامة التجارية بالعربية والفرنسية والإنجليزية.',
        },
        {
          num: '03',
          title: 'انشر',
          subtitle: 'واجهة API وقنوات فورية',
          desc: 'انشر أداة الويب أو اربط واتساب وسلاك وتيليجرام بنقرة واحدة وتابع النتائج مباشرة.',
        },
      ],
    },
    demo: {
      eyebrow: 'تجربة حية بالذكاء الاصطناعي',
      title: 'اختبر الوكيل الذكي مباشرة هنا',
      subtitle: 'متصل بمحرك الذكاء الاصطناعي على الخادم في الوقت الفعلي. اكتب سؤالك بالعربية أو الفرنسية أو الإنجليزية.',
      activeChannel: 'القناة النشطة',
      initialBotMessage:
        'مرحباً! أنا المساعد الذكي المباشر. جرّب سؤالي باللغة العربية أو الفرنسية حول تكامل واتساب أو نظام RAG أو الأسعار.',
      initialMeta: 'AR · Web Widget · المحرك جاهز',
      typing: 'يقوم المساعد بصياغة الإجابة…',
      placeholder: 'اكتب رسالتك هنا (AR, FR, EN)…',
      send: 'إرسال',
      resetTitle: 'إعادة تعيين المحادثة',
      quickPrompts: [
        'ما هي اللغات المدعومة؟',
        'Comment intégrer WhatsApp ?',
        'كم تبلغ تكلفة الباقات؟',
        'كيف يتم تأمين البيانات وفق GDPR؟',
      ],
      poweredBy: 'مدعوم بمحرك الذكاء الاصطناعي',
    },
    useCases: {
      eyebrow: 'حالات الاستخدام',
      title: 'مصمم لكل قطاع يتطلب دقة عالية.',
      items: [
        {
          id: 'support',
          label: 'دعم العملاء',
          metric: 'انخفاض تذاكر المستوى الأول بنسبة 68%',
          title: 'حل فوري على مدار الساعة مع تصعيد ذكي',
          desc: 'عالج الاستفسارات المتكررة تلقائياً وحوّل الحالات الحساسة إلى فريقك البشري مع ملخص كامل.',
          bullets: [
            'زمن استجابة أقل من ثانية واحدة',
            'اكتشاف الاستعجال والنية بلغات متعددة',
            'مزامنة فورية مع أنظمة إدارة العملاء CRM',
          ],
        },
        {
          id: 'ecommerce',
          label: 'التجارة الإلكترونية',
          metric: '+24% زيادة في متوسط قيمة السلة',
          title: 'مستشار مبيعات ذكي على واتساب والويب',
          desc: 'اقترح المنتجات المناسبة وتابع الطلبات وأعد تفعيل السلات المتروكة بروابط دفع مباشرة.',
          bullets: [
            'تكامل مباشر مع Shopify و WooCommerce',
            'تتبع تلقائي للشحنات برقم الطلب',
            'محادثات مبيعات بالعربية والفرنسية والإنجليزية',
          ],
        },
        {
          id: 'hr',
          label: 'الموارد البشرية',
          metric: 'توفير 12 ساعة أسبوعياً لكل فريق',
          title: 'مساعد داخلي متصل بسلاك وتيمز',
          desc: 'أجب فوراً عن أسئلة الموظفين حول الإجازات والسياسات الداخلية وسرّع تأهيل الموظفين الجدد.',
          bullets: [
            'فهرسة آمنة لمستندات Notion و Drive',
            'تأهيل أولي للمرشحين عبر المحادثة',
            'صلاحيات دخول مؤسسية SSO SAML',
          ],
        },
        {
          id: 'health',
          label: 'الصحة والعيادات',
          metric: 'تقليل المكالمات الفائتة بنسبة 45%',
          title: 'حجز المواعيد وتوجيه المرضى متعدد اللغات',
          desc: 'اسمح للمرضى بحجز أو تعديل مواعيدهم عبر الرسائل على مدار الساعة بلغتهم الأم وبأمان تام.',
          bullets: [
            'تذكيرات مواعيد تلقائية عبر واتساب',
            'تشفير شامل AES-256',
            'عدم استخدام محادثات المرضى لتدريب نماذج عامة',
          ],
        },
      ],
    },
    developers: {
      eyebrow: 'واجهة API و Webhooks',
      title: 'مصمم للمطورين الذين يطلبون تحكماً كاملاً.',
      subtitle:
        'ادمج وكلاء الذكاء الاصطناعي في أنظمتك عبر واجهة REST (/api/v1/agents/chat) ومكتبات TypeScript/Python وتوقيعات Webhook HMAC-SHA256.',
      bullets: [
        'زمن استجابة عالمي أقل من 220 مللي ثانية',
        'توثيق OpenAPI 3.1 ومفاتيح API مدارة من الاستوديو',
        'توقيعات HMAC-SHA256 وتصدير فوري للبيانات',
      ],
      copy: 'نسخ',
      copied: 'تم النسخ',
    },
    pricing: {
      eyebrow: 'الأسعار بالدينار التونسي',
      title: 'أسعار واضحة وميسّرة للشركات التونسية',
      monthly: 'شهري',
      annual: 'سنوي · خصم 20%',
      recommended: 'موصى به',
      perMonth: '/ شهرياً',
      currency: 'د.ت',
      paymentNote:
        'دفع سهل بالدينار التونسي بدون بطاقة دولية: D17، فلوسي (Flouci)، e-Dinar، بطاقة بنكية CIB أو تحويل بنكي محلي.',
      contactTeam: 'تواصل مع الفريق',
      startTrial: 'ابدأ التجربة المجانية',
      plans: [
        {
          name: 'Starter',
          desc: 'مثالية لإطلاق أول مساعد ذكي على موقعك أو متجرك.',
          monthly: 19,
          yearly: 15,
          features: [
            '10,000 رسالة شهرياً',
            'وكيلان ذكيان نشطان',
            'أداة الويب + تيليجرام',
            'العربية والدارجة التونسية والفرنسية',
            'قاعدة معرفة (50 ميجابايت)',
          ],
          highlighted: false,
        },
        {
          name: 'Pro',
          desc: 'للشركات الناشئة والمتاجر الإلكترونية والفرق متعددة القنوات.',
          monthly: 49,
          yearly: 39,
          features: [
            '100,000 رسالة شهرياً',
            'وكلاء غير محدودين وواجهة API كاملة',
            'واتساب وسلاك وماسنجر',
            'تحليلات متقدمة وتصدير CSV',
            'دفع سهل عبر D17 و Flouci و CIB',
          ],
          highlighted: true,
        },
        {
          name: 'Enterprise',
          desc: 'بنية مخصصة واتفاقية مستوى خدمة وفوترة محلية للشركات.',
          monthly: 149,
          yearly: 119,
          features: [
            'حجم مخصص وبنية سحابية معزولة',
            'دخول موحد SSO SAML وصلاحيات RBAC',
            'استضافة معزولة أو محلية',
            'مدير حساب مخصص و SLA 99.99%',
            'تحويل بنكي وفاتورة رسمية بالدينار',
          ],
          highlighted: false,
        },
      ],
    },
    testimonials: {
      prev: 'الشهادة السابقة',
      next: 'الشهادة التالية',
      items: [
        {
          quote:
            'خلال ثلاثة أسابيع، استوعب مساعد واتساب لدينا 71% من طلبات خدمة العملاء بالعربية والفرنسية مع تقييم رضا 4.8 من 5.',
          author: 'أميرة بن صالح',
          role: 'مديرة تجربة العملاء، NovaRetail',
        },
        {
          quote:
            'مكتبة TypeScript وواجهة RAG في منتهى السلاسة. قمنا بفهرسة كتالوج يضم 18,000 منتج خلال ظهيرة واحدة.',
          author: 'لوكاس مورو',
          role: 'نائب رئيس الهندسة، FinPulse',
        },
        {
          quote:
            'توفر فرق الموارد البشرية أكثر من 12 ساعة أسبوعياً على سلاك بفضل الإجابات الفورية الموثقة بالمصادر.',
          author: 'ياسمين الإدريسي',
          role: 'رئيسة الموارد البشرية، Kinetix RH',
        },
      ],
    },
    faq: {
      eyebrow: 'الأسئلة الشائعة',
      title: 'كل ما تحتاج معرفته قبل البدء',
      items: [
        {
          q: 'هل أحتاج إلى خبرة برمجية لإنشاء روبوت محادثة فعال؟',
          a: 'لا. يتيح لك المحرر المرئي بالسحب والإفلات بناء تدفقات كاملة وربط قاعدة معرفتك خلال دقائق، مع توفر واجهة API للمطورين.',
        },
        {
          q: 'كيف يتم دعم اللغتين العربية والفرنسية؟',
          a: 'يكتشف محرك معالجة اللغة تلقائياً لغة المستخدم (العربية الفصحى أو اللهجات أو الفرنسية أو الإنجليزية) ويضبط اتجاه العرض RTL/LTR تلقائياً.',
        },
        {
          q: 'هل تُستخدم بيانات شركتي لتدريب نماذج عامة؟',
          a: 'أبداً. تبقى مستنداتك ومحادثاتك معزولة ومشفرة بتقنية AES-256 على خوادم أوروبية متوافقة مع اللائحة العامة لحماية البيانات GDPR.',
        },
        {
          q: 'هل يمكن تحويل المحادثة إلى موظف بشري؟',
          a: 'نعم. بمجرد طلب العميل أو انخفاض درجة الثقة، يتم تحويل المحادثة مع ملخص فوري إلى صندوق الوارد الموحد وسلاك.',
        },
      ],
    },
    finalCta: {
      titleStart: 'هل أنت مستعد للارتقاء بتجربة عملائك مع',
      subtitle: 'أنشئ أول مساعد ذكاء اصطناعي خلال دقائق وقس الأثر منذ المحادثات الأولى.',
      ctaTrial: 'ابدأ مجاناً الآن',
      ctaDemo: 'احجز عرضاً توضيحياً',
    },
    footer: {
      tagline: 'منصة هجينة بدون كود و API لتصميم وتدريب ونشر مساعدات الذكاء الاصطناعي متعددة اللغات.',
      product: 'المنتج',
      visualBuilder: 'المحرر المرئي',
      workflow: 'منهجية 3 خطوات',
      interactiveDemo: 'التجربة التفاعلية',
      transparentPricing: 'الأسعار والباقات',
      developers: 'المطورون',
      restDocs: 'توثيق REST API',
      sdks: 'مكتبات TypeScript و Python',
      useCases: 'حالات الاستخدام',
      securityFaq: 'الأمان والأسئلة الشائعة',
      compliance: 'الامتثال والقانون',
      euHosting: 'الاستضافة الأوروبية و GDPR',
      encryption: 'تشفير AES-256 و TLS 1.3',
      privacy: 'سياسة الخصوصية',
      terms: 'شروط الاستخدام',
      studioAccess: 'الدخول إلى الاستوديو',
      rights: 'جميع الحقوق محفوظة.',
    },
    share: {
      title: 'شارك المنصة مع شبكتك',
      subtitle: 'عرّف فريقك على الاستوديو المرئي وواجهة المحادثة البرمجية.',
      copyLink: 'نسخ الرابط',
      copied: 'تم نسخ الرابط',
    },
    theme: {
      light: 'فاتح',
      dark: 'داكن',
      toLight: 'الوضع الفاتح',
      toDark: 'الوضع الداكن',
    },
    modal: {
      demoEyebrow: 'عرض مخصص · 15 دقيقة',
      trialEyebrow: 'تجربة مجانية · 14 يوماً بدون بطاقة',
      demoTitle: 'اكتشف المنصة مباشرة',
      trialTitle: 'أنشئ أول مساعد ذكي لك',
      demoDesc: 'يعرض لك مهندس الحلول المحرر المرئي ونظام RAG وواجهة API.',
      trialDesc: 'وصول فوري للاستوديو وواجهة API و 5,000 رسالة مجانية.',
      emailLabel: 'البريد الإلكتروني للعمل *',
      companyLabel: 'الشركة أو المشروع',
      companyPlaceholder: 'اسم فريقك',
      submitDemo: 'حجز العرض التوضيحي',
      submitTrial: 'إطلاق المساحة المجانية',
      submitting: 'جاري التسجيل…',
      successTitle: 'تم تسجيل طلبك بنجاح',
      successDesc: 'تم حفظ طلبك للبريد',
      emailDelivered: 'تم إرسال رسالة تأكيد إلى بريدك الإلكتروني.',
      emailQueued: 'حسابك جاهز الآن للدخول إلى الاستوديو.',
      backToSite: 'العودة إلى الموقع',
      openStudioNow: 'فتح الاستوديو الآن',
      invalidEmail: 'يرجى إدخال بريد إلكتروني مهني صحيح.',
    },
    legal: {
      close: 'إغلاق',
      tabs: {
        privacy: 'سياسة الخصوصية',
        terms: 'شروط الاستخدام',
        gdpr: 'حماية البيانات GDPR',
      },
      updatedAt: 'آخر تحديث: مارس 2026',
    },
  },
  en: {
    nav: {
      features: 'Features',
      howItWorks: 'How it works',
      demo: 'Live Demo',
      developers: 'Developers',
      pricing: 'Pricing',
      studio: 'Studio',
      freeTrial: 'Free Trial',
      openStudio: 'Open Studio',
      openMenu: 'Open menu',
      closeMenu: 'Close menu',
    },
    hero: {
      eyebrow: 'NO-CODE STUDIO · REST API & SDK · FRENCH, ARABIC, ENGLISH',
      titleStart: 'AI assistants that ',
      titleHighlight: 'truly understand',
      titleEnd: ' your customers.',
      subtitle:
        'combines a drag-and-drop visual flow builder and a developer API to design, train, and deploy multilingual chatbots across WhatsApp, Slack, Web, and Messenger in under 10 minutes.',
      ctaPrimary: 'Start free trial',
      ctaDemo: 'Try live demo',
      meta1: 'No credit card required',
      meta2: '5,000 free messages',
      meta3: 'Average latency < 220 ms',
    },
    logos: {
      heading: 'DEPLOYED BY OVER 1,400 PRODUCT AND SUPPORT TEAMS',
    },
    features: {
      eyebrow: 'PLATFORM CAPABILITIES',
      title: 'Everything you need to automate without losing the human touch.',
      subtitle: 'An architecture engineered for both operations teams and demanding software engineers.',
      items: [
        {
          kicker: '01 · No-Code Studio',
          title: 'Drag-and-drop visual flow builder',
          desc: 'Orchestrate complex conversational trees with dynamic variables, conditional branching, and webhook calls without writing a single line of code.',
        },
        {
          kicker: '02 · Français · العربية · English',
          title: 'Native multilingual NLP (FR, AR, EN)',
          desc: 'Accurate understanding of French, Modern Standard Arabic, dialects, and English with automatic language detection and instant RTL switching.',
        },
        {
          kicker: '03 · WhatsApp · Slack · Messenger · Telegram',
          title: 'Unified omnichannel integrations',
          desc: 'Connect WhatsApp Business, Slack, Messenger, Telegram, and your Web Widget in a single synchronized inbox.',
        },
        {
          kicker: '04 · Vector Indexing',
          title: 'Verified RAG knowledge base',
          desc: 'Import PDFs, live URLs, Notion docs, and product sheets. Your assistant answers strictly from your certified sources.',
        },
        {
          kicker: '05 · Real-time Operations',
          title: 'Analytics & seamless human handoff',
          desc: 'Track resolution rate, CSAT, and cost savings, with instant escalation to human agents whenever nuance is needed.',
        },
      ],
    },
    howItWorks: {
      eyebrow: '3-STEP WORKFLOW',
      titleStart: 'From idea to production in ',
      titleHighlight: '3 steps',
      steps: [
        {
          num: '01',
          title: 'Design',
          subtitle: 'Visual canvas or JSON schema',
          desc: 'Sketch conversational scenarios via drag-and-drop or start from ready-made industry templates for support, sales, and booking.',
        },
        {
          num: '02',
          title: 'Train',
          subtitle: 'Vector RAG indexing',
          desc: 'Connect your PDFs, URLs, Notion pages, and catalogs. The engine tunes brand tone and validates answers in French, Arabic, and English.',
        },
        {
          num: '03',
          title: 'Deploy',
          subtitle: 'Edge API & instant channels',
          desc: 'Publish your Web widget or connect WhatsApp, Slack, Messenger, and Telegram in one click and monitor resolution live.',
        },
      ],
    },
    demo: {
      eyebrow: 'LIVE AI ENGINE DEMO',
      title: 'Test the live AI agent right here',
      subtitle: 'Connected to our real server-side AI engine. Ask anything in English, French, or Arabic.',
      activeChannel: 'Active channel',
      initialBotMessage:
        'Hello! I am the live AI assistant. Ask me about WhatsApp integrations, vector RAG knowledge bases, pricing, or test me in Arabic and French.',
      initialMeta: 'EN · Web Widget · AI Engine Ready',
      typing: 'Assistant is generating a response…',
      placeholder: 'Write your message (EN, FR, AR)…',
      send: 'Send',
      resetTitle: 'Reset conversation',
      quickPrompts: [
        'How to integrate WhatsApp?',
        'ما هي اللغات المدعومة؟',
        'What are your API pricing tiers?',
        'GDPR & EU hosting compliance?',
      ],
      poweredBy: 'Powered by server-side AI engine',
    },
    useCases: {
      eyebrow: 'INDUSTRY USE CASES',
      title: 'Engineered for every demanding team.',
      items: [
        {
          id: 'support',
          label: 'Customer Support',
          metric: '-68% Tier-1 tickets in 60 days',
          title: '24/7 instant resolution with smart handoff',
          desc: 'Automate repetitive requests (order tracking, billing, resets) and escalate sensitive cases to human agents with full AI summaries.',
          bullets: [
            'Sub-second response times',
            'Multilingual urgency and intent detection',
            'Real-time bidirectional CRM sync',
          ],
        },
        {
          id: 'ecommerce',
          label: 'E-Commerce',
          metric: '+24% average order value lift',
          title: 'AI shopping advisor on WhatsApp & Web',
          desc: 'Recommend the right products based on customer intent, handle returns, and recover abandoned carts with direct checkout links.',
          bullets: [
            'Native Shopify and WooCommerce connectors',
            'Automated parcel tracking by order number',
            'Conversational commerce in FR, AR, and EN',
          ],
        },
        {
          id: 'hr',
          label: 'Human Resources',
          metric: '12 hrs saved per week per team',
          title: 'Internal assistant on Slack and Teams',
          desc: 'Instantly answer employee questions on leave policies, benefits, and internal docs while streamlining onboarding.',
          bullets: [
            'Secure Notion, Confluence, and Drive indexing',
            'Conversational candidate pre-screening',
            'Department-level SSO SAML access control',
          ],
        },
        {
          id: 'health',
          label: 'Healthcare',
          metric: '-45% missed front-desk calls',
          title: 'Multilingual appointment booking & triage',
          desc: 'Enable patients to schedule, reschedule, or prepare for visits 24/7 via messaging in their native language with encrypted hosting.',
          bullets: [
            'Automated WhatsApp appointment reminders',
            'End-to-end AES-256 encryption',
            'Zero model training on patient conversations',
          ],
        },
      ],
    },
    developers: {
      eyebrow: 'API-FIRST & WEBHOOKS',
      title: 'Built for developers who demand full control.',
      subtitle:
        'Embed our agents into your backend with REST endpoints (/api/v1/agents/chat), typed SDKs, HMAC-SHA256 signed webhooks, and Studio-managed API keys.',
      bullets: [
        'Global edge latency under 220 ms',
        'OpenAPI 3.1 REST API and TypeScript / Python SDKs',
        'HMAC-SHA256 webhooks & real-time exports',
      ],
      copy: 'Copy',
      copied: 'Copied',
    },
    pricing: {
      eyebrow: 'TUNISIAN DINAR PRICING',
      title: 'Simple pricing built for Tunisia',
      monthly: 'Monthly',
      annual: 'Annual · Save 20%',
      recommended: 'Recommended',
      perMonth: '/ month',
      currency: 'TND',
      paymentNote:
        'Pay easily in Tunisian Dinars (no international card needed): D17, Flouci, e-Dinar, local CIB card, or bank transfer.',
      contactTeam: 'Contact team',
      startTrial: 'Start free trial',
      plans: [
        {
          name: 'Starter',
          desc: 'Ideal for launching a first assistant on your site or store.',
          monthly: 19,
          yearly: 15,
          features: [
            '10,000 messages / month',
            '2 active AI agents',
            'Web Widget + Telegram',
            'French, Arabic & Tunisian Derja NLP',
            'Knowledge base (50 MB)',
          ],
          highlighted: false,
        },
        {
          name: 'Pro',
          desc: 'For Tunisian startups, e-commerce, and growing omnichannel teams.',
          monthly: 49,
          yearly: 39,
          features: [
            '100,000 messages / month',
            'Unlimited agents & full API',
            'WhatsApp, Slack, Messenger',
            'Advanced analytics & CSV export',
            'Local D17, Flouci, CIB & invoice billing',
          ],
          highlighted: true,
        },
        {
          name: 'Enterprise',
          desc: 'Dedicated infrastructure, SLA, and local corporate billing.',
          monthly: 149,
          yearly: 119,
          features: [
            'Custom volume + dedicated Edge',
            'SAML SSO & granular RBAC',
            'Isolated hosting / On-Premise',
            'Dedicated Account Manager & 99.99% SLA',
            'Bank transfer & local TND invoicing',
          ],
          highlighted: false,
        },
      ],
    },
    testimonials: {
      prev: 'Previous testimonial',
      next: 'Next testimonial',
      items: [
        {
          quote:
            'Within three weeks, our WhatsApp assistant resolved 71% of support inquiries in French and Arabic while keeping a 4.8 / 5 CSAT score.',
          author: 'Amira Ben Salah',
          role: 'VP Customer Experience, NovaRetail',
        },
        {
          quote:
            'The TypeScript SDK and RAG pipeline are remarkably clean. We indexed our 18,000-SKU catalog in a single afternoon.',
          author: 'Lucas Moreau',
          role: 'VP Engineering, FinPulse',
        },
        {
          quote:
            'Our HR teams save over 12 hours every week on Slack. New hires receive verified, sourced answers immediately.',
          author: 'Yasmine El Idrissi',
          role: 'Head of People, Kinetix RH',
        },
      ],
    },
    faq: {
      eyebrow: 'FREQUENTLY ASKED QUESTIONS',
      title: 'Everything you need to know',
      items: [
        {
          q: 'Do I need coding skills to build an effective chatbot?',
          a: 'No. The Studio drag-and-drop visual builder lets you design full flows and index documents in minutes, while the REST API empowers engineering teams.',
        },
        {
          q: 'How do French and Arabic NLP work together?',
          a: 'Our NLP pipeline automatically detects user language (French, Modern Standard Arabic, dialects, or English) and switches RTL/LTR direction seamlessly.',
        },
        {
          q: 'Is my company data used to train public models?',
          a: 'Never. Your documents and conversations stay strictly isolated in your AES-256 encrypted European workspace in full GDPR compliance.',
        },
        {
          q: 'Can I escalate a conversation to a human agent?',
          a: 'Yes. Whenever requested or when confidence drops, the bot hands off the summarized thread to your unified inbox and Slack.',
        },
      ],
    },
    finalCta: {
      titleStart: 'Ready to transform customer experience with',
      subtitle: 'Build your first AI assistant in minutes and measure ROI from day one.',
      ctaTrial: 'Start for free',
      ctaDemo: 'Schedule a demo',
    },
    footer: {
      tagline:
        'Hybrid no-code and API platform to design, train, and deploy multilingual AI assistants at scale.',
      product: 'Product',
      visualBuilder: 'Visual builder',
      workflow: '3-step workflow',
      interactiveDemo: 'Interactive demo',
      transparentPricing: 'Transparent pricing',
      developers: 'Developers',
      restDocs: 'REST API docs',
      sdks: 'TypeScript & Python SDKs',
      useCases: 'Industry use cases',
      securityFaq: 'Security & FAQ',
      compliance: 'Compliance & Legal',
      euHosting: 'EU Hosting & GDPR',
      encryption: 'AES-256 & TLS 1.3 Encryption',
      privacy: 'Privacy Policy',
      terms: 'Terms of Service',
      studioAccess: 'Open No-Code Studio',
      rights: 'All rights reserved.',
    },
    share: {
      title: 'Share with your network',
      subtitle: 'Introduce your peers to our no-code studio and conversational API.',
      copyLink: 'Copy link',
      copied: 'Link copied',
    },
    theme: {
      light: 'Light',
      dark: 'Dark',
      toLight: 'Light mode',
      toDark: 'Dark mode',
    },
    modal: {
      demoEyebrow: 'Personalized demo · 15 min',
      trialEyebrow: 'Free trial · 14 days, no card required',
      demoTitle: 'See it live',
      trialTitle: 'Create your first AI assistant',
      demoDesc: 'A solutions engineer will walk you through the visual builder, multilingual RAG, and REST API.',
      trialDesc: 'Immediate access to the no-code studio, REST API, and 5,000 free messages.',
      emailLabel: 'Work email *',
      companyLabel: 'Company or project',
      companyPlaceholder: 'Your team name',
      submitDemo: 'Book my demo',
      submitTrial: 'Launch free workspace',
      submitting: 'Submitting…',
      successTitle: 'Request confirmed',
      successDesc: 'Your request has been saved for',
      emailDelivered: 'A confirmation email has been sent.',
      emailQueued: 'Your Studio workspace is ready right now.',
      backToSite: 'Back to site',
      openStudioNow: 'Open Studio now',
      invalidEmail: 'Please enter a valid work email address.',
    },
    legal: {
      close: 'Close',
      tabs: {
        privacy: 'Privacy Policy',
        terms: 'Terms of Service',
        gdpr: 'GDPR & EU Hosting',
      },
      updatedAt: 'Last updated: March 2026',
    },
  },
};
