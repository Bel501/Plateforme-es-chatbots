# SynapseFlow — Plateforme de Chatbots & Assistants IA

Site vitrine one-page immersif pour **SynapseFlow** (nom et marque personnalisables dans `src/config/platform.ts`), combinant studio no-code/low-code et API développeur pour assistants conversationnels multilingues.

## Stack technique

- **React 19 + TypeScript + Vite**
- **Tailwind CSS v4**
- **Three.js + React Three Fiber + Drei** (scène 3D interactive pilotée par le scroll)
- **Lenis + GSAP ScrollTrigger** (défilement fluide avec inertie et animations synchronisées)
- **Motion (Framer Motion)** (micro-interactions UI et transitions accessibles)

## Architecture du projet

```text
src/
├── config/platform.ts              # Marque & coordonnées centralisées
├── hooks/
│   ├── useMediaQuery.ts            # Détection responsive / tactile
│   └── useReducedMotion.ts         # Respect prefers-reduced-motion
├── components/
│   ├── three/
│   │   ├── Experience3D.tsx        # Orbe GLSL → Réseau nodal → Chat 3D
│   │   └── SceneCanvas.tsx         # Chargement différé + fallback mobile
│   ├── ui/
│   │   ├── CustomCursor.tsx        # Curseur magnétique personnalisé
│   │   ├── MagneticButton.tsx      # Bouton avec attraction magnétique
│   │   ├── Preloader.tsx           # Écran de chargement animé
│   │   ├── ScrollProgress.tsx      # Barre de progression de lecture
│   │   └── TrialModal.tsx          # Modale d'inscription essai / démo
│   ├── layout/
│   │   ├── Navbar.tsx              # Navigation fixe + ancres animées
│   │   └── Footer.tsx              # Pied de page complet
│   └── sections/                   # Les 11 sections one-page
└── App.tsx                         # Orchestration Lenis + GSAP + Scène 3D
```

## Lancer le projet

```bash
npm install
npm run dev
```

Pour générer le build de production :

```bash
npm run build
```
