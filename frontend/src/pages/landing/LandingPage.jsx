import React, { useEffect } from 'react';
import HeroSection from './HeroSection';
import { HowItWorksSection, ProductShowcaseSection } from './JourneyAndShowcase';
import LandingNavbar from './LandingNavbar';
import { FeaturesSection, ProblemSolutionSection } from './ProblemAndFeatures';
import {
  FaqSection,
  FinalCtaSection,
  LandingFooter,
  WhyGapFinderSection,
} from './WhyFaqFooter';

export default function LandingPage({
  isAuthenticated,
  onSignIn,
  onGetStarted,
  onOpenDashboard,
}) {
  // Scroll-triggered section entrance observer
  useEffect(() => {
    const els = document.querySelectorAll('.reveal-section');
    if (!els.length) return;

    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
    if (reduced) {
      els.forEach((el) => el.classList.add('is-visible'));
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            observer.unobserve(entry.target);
          }
        }
      },
      { threshold: 0.12, rootMargin: '0px 0px -40px 0px' }
    );

    els.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, []);

  const scrollToHowItWorks = () => {
    document.getElementById('how-it-works')?.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <div className="ambient-canvas min-h-dvh flex flex-col">
      <a href="#home" className="skip-link visually-hidden">
        Skip to main content
      </a>

      <LandingNavbar
        isAuthenticated={isAuthenticated}
        onSignIn={onSignIn}
        onGetStarted={onGetStarted}
        onOpenDashboard={onOpenDashboard}
      />

      <main className="flex-1">
        <HeroSection
          onStartFree={isAuthenticated ? onOpenDashboard : onGetStarted}
          onExploreHow={scrollToHowItWorks}
        />
        <ProblemSolutionSection />
        <FeaturesSection />
        <HowItWorksSection />
        <ProductShowcaseSection />
        <WhyGapFinderSection />
        <FinalCtaSection onStartJourney={isAuthenticated ? onOpenDashboard : onGetStarted} />
        <FaqSection />
      </main>

      <LandingFooter
        onSignIn={onSignIn}
        onGetStarted={isAuthenticated ? onOpenDashboard : onGetStarted}
      />
    </div>
  );
}
