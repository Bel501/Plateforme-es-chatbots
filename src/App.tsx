import { useCallback, useEffect, useRef, useState } from 'react';
import Lenis from 'lenis';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

import { useReducedMotion } from './hooks/useReducedMotion';
import { useTheme } from './hooks/useTheme';
import SceneCanvas from './components/three/SceneCanvas';
import Preloader from './components/ui/Preloader';
import CustomCursor from './components/ui/CustomCursor';
import ScrollProgress from './components/ui/ScrollProgress';
import TrialModal, { type ModalMode } from './components/ui/TrialModal';
import LegalModal, { type LegalTab } from './components/ui/LegalModal';
import LanguageSwitcher from './components/ui/LanguageSwitcher';
import ThemeToggle from './components/ui/ThemeToggle';
import Navbar from './components/layout/Navbar';
import Footer from './components/layout/Footer';
import StudioShell from './components/studio/StudioShell';

import HeroSection from './components/sections/HeroSection';
import LogosSection from './components/sections/LogosSection';
import FeaturesSection from './components/sections/FeaturesSection';
import HowItWorksSection from './components/sections/HowItWorksSection';
import InteractiveDemoSection from './components/sections/InteractiveDemoSection';
import UseCasesSection from './components/sections/UseCasesSection';
import DevelopersSection from './components/sections/DevelopersSection';
import PricingSection from './components/sections/PricingSection';
import TestimonialsSection from './components/sections/TestimonialsSection';
import FaqSection from './components/sections/FaqSection';
import FinalCtaSection from './components/sections/FinalCtaSection';

gsap.registerPlugin(ScrollTrigger);

export default function App() {
  const [viewMode, setViewMode] = useState<'landing' | 'studio'>('landing');
  const [loading, setLoading] = useState(true);
  const [scrollUiProgress, setScrollUiProgress] = useState(0);
  const [modalState, setModalState] = useState<{ open: boolean; mode: ModalMode }>({
    open: false,
    mode: 'trial',
  });
  const [legalState, setLegalState] = useState<{ open: boolean; tab: LegalTab }>({
    open: false,
    tab: 'privacy',
  });

  const scrollProgressRef = useRef(0);
  const lenisRef = useRef<Lenis | null>(null);
  const reducedMotion = useReducedMotion();
  const { theme, toggleTheme } = useTheme();

  useEffect(() => {
    const timer = window.setTimeout(() => setLoading(false), 1200);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (viewMode === 'studio') return;

    if (reducedMotion) {
      const onNativeScroll = () => {
        const max = document.documentElement.scrollHeight - window.innerHeight;
        const p = max > 0 ? window.scrollY / max : 0;
        scrollProgressRef.current = p;
        setScrollUiProgress(p);
      };
      window.addEventListener('scroll', onNativeScroll, { passive: true });
      return () => window.removeEventListener('scroll', onNativeScroll);
    }

    const lenis = new Lenis({
      duration: 1.15,
      easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
      smoothWheel: true,
    });
    lenisRef.current = lenis;

    lenis.on('scroll', ({ progress }: { progress: number }) => {
      scrollProgressRef.current = progress;
      setScrollUiProgress(progress);
      ScrollTrigger.update();
    });

    const tick = (time: number) => lenis.raf(time * 1000);
    gsap.ticker.add(tick);
    gsap.ticker.lagSmoothing(0);

    const ctx = gsap.context(() => {
      gsap.utils.toArray<HTMLElement>('[data-gsap="reveal"]').forEach((el) => {
        gsap.from(el, {
          y: 28,
          opacity: 0,
          duration: 0.7,
          ease: 'power3.out',
          clearProps: 'transform,opacity',
          scrollTrigger: {
            trigger: el,
            start: 'top 86%',
            once: true,
          },
        });
      });

      gsap.utils.toArray<HTMLElement>('[data-gsap="line-reveal"]').forEach((el) => {
        gsap.from(el, {
          y: 20,
          opacity: 0,
          duration: 0.75,
          ease: 'power2.out',
          clearProps: 'transform,opacity',
          scrollTrigger: {
            trigger: el,
            start: 'top 88%',
            once: true,
          },
        });
      });

      const steps = gsap.utils.toArray<HTMLElement>('[data-gsap-step]');
      const pinSection = document.querySelector('[data-gsap-pin="how-it-works"]');
      if (steps.length > 0 && pinSection) {
        gsap.from(steps, {
          y: 32,
          opacity: 0,
          stagger: 0.16,
          duration: 0.7,
          ease: 'power2.out',
          clearProps: 'transform,opacity',
          scrollTrigger: {
            trigger: pinSection,
            start: 'top 76%',
            once: true,
          },
        });
      }

      gsap.utils.toArray<HTMLElement>('[data-gsap-parallax]').forEach((el) => {
        const speed = Number(el.dataset.gsapParallax ?? '0.1');
        gsap.to(el, {
          y: () => -window.innerHeight * speed,
          ease: 'none',
          scrollTrigger: {
            trigger: el,
            start: 'top top',
            end: 'bottom top',
            scrub: true,
          },
        });
      });
    });

    return () => {
      ctx.revert();
      gsap.ticker.remove(tick);
      lenis.destroy();
      lenisRef.current = null;
    };
  }, [reducedMotion, viewMode]);

  const handleNavigate = useCallback((href: string) => {
    const target = document.querySelector(href);
    if (!target) return;
    if (lenisRef.current) {
      lenisRef.current.scrollTo(target as HTMLElement, { offset: -72 });
    } else {
      target.scrollIntoView({ behavior: 'smooth' });
    }
  }, []);

  const openModal = useCallback((mode: ModalMode = 'trial') => {
    setModalState({ open: true, mode });
  }, []);

  const openLegal = useCallback((tab: LegalTab) => {
    setLegalState({ open: true, tab });
  }, []);

  const handleSceneReady = useCallback(() => {
    window.setTimeout(() => setLoading(false), 260);
  }, []);

  if (viewMode === 'studio') {
    return (
      <>
        <CustomCursor />
        <StudioShell
          onExitStudio={() => {
            setViewMode('landing');
            window.scrollTo({ top: 0 });
          }}
          theme={theme}
          onToggleTheme={toggleTheme}
        />
      </>
    );
  }

  return (
    <div className="relative min-h-screen bg-grid-pattern">
      <Preloader isLoading={loading} />
      <CustomCursor />
      <ScrollProgress progress={scrollUiProgress} />

      <SceneCanvas
        scrollProgressRef={scrollProgressRef}
        theme={theme}
        onReady={handleSceneReady}
      />

      <Navbar
        onNavigate={handleNavigate}
        onOpenModal={openModal}
        onOpenStudio={() => setViewMode('studio')}
      />

      <main>
        <HeroSection
          onOpenModal={openModal}
          onScrollToDemo={() => handleNavigate('#demo')}
        />
        <LogosSection />
        <FeaturesSection />
        <HowItWorksSection />
        <InteractiveDemoSection />
        <UseCasesSection />
        <DevelopersSection />
        <PricingSection onOpenModal={openModal} />
        <TestimonialsSection />
        <FaqSection />
        <FinalCtaSection onOpenModal={openModal} />
      </main>

      <Footer
        onNavigate={handleNavigate}
        theme={theme}
        onToggleTheme={toggleTheme}
        onOpenLegal={openLegal}
        onOpenStudio={() => setViewMode('studio')}
      />

      <LanguageSwitcher variant="floating" />
      <ThemeToggle theme={theme} onToggle={toggleTheme} />

      <TrialModal
        isOpen={modalState.open}
        mode={modalState.mode}
        onClose={() => setModalState((s) => ({ ...s, open: false }))}
        onOpenStudio={() => setViewMode('studio')}
      />

      <LegalModal
        isOpen={legalState.open}
        activeTab={legalState.tab}
        onChangeTab={(tab) => setLegalState((s) => ({ ...s, tab }))}
        onClose={() => setLegalState((s) => ({ ...s, open: false }))}
      />
    </div>
  );
}
