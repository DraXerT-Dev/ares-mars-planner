import React from "react";
import { LanguageSwitch, useLanguage } from "../i18n";


function PublicHeader() {
  const { t } = useLanguage();
  return (
    <header className="welcome-header">
      <a className="brand" href="/" aria-label="ARES, página de inicio">
        <span className="brand-mark">A</span>
        <span><strong>ARES</strong><small>MARS SURFACE SYSTEMS</small></span>
      </a>
      <nav className="welcome-nav" aria-label={t.navLabel}>
        <a href="/">{t.navHome}</a>
        <a href="/instrucciones">{t.navInstructions}</a>
        <LanguageSwitch />
        <a className="nav-launch" href="/planner">{t.navPlanner}</a>
      </nav>
    </header>
  );
}

function PublicFooter() {
  const { t } = useLanguage();
  return (
    <footer className="welcome-footer">
      <span>{t.educational}</span>
      <span>HiRISE · Curiosity · RAD</span>
      <span>{t.notOperational}</span>
    </footer>
  );
}

export function LandingPage() {
  const { t } = useLanguage();
  return (
    <div className="welcome-shell">
      <PublicHeader />
      <main>
        <section className="welcome-hero">
          <div className="hero-copy">
            <span className="welcome-kicker"><i /> {t.heroKicker}</span>
            <h1>{t.heroTitle}</h1>
            <p>{t.heroBody}</p>
            <div className="hero-actions">
              <a className="welcome-primary" href="/planner">{t.start} <span>↗</span></a>
              <a className="welcome-secondary" href="/instrucciones">{t.viewInstructions}</a>
            </div>
            <div className="hero-disclaimer">
              <b>{t.scope}</b><span>{t.disclaimer}</span>
            </div>
          </div>
          <div className="hero-visual" aria-label={t.planetVisual}>
            <div className="planet-orbit orbit-one" />
            <div className="planet-orbit orbit-two" />
            <div className="mars-disc"><span>GALE</span><i /></div>
            <div className="visual-readout readout-top"><small>{t.region}</small><b>GALE · 5.4°S 137.8°E</b></div>
            <div className="visual-readout readout-bottom"><small>{t.source}</small><b>DTM HiRISE · ~1 m/px</b></div>
          </div>
        </section>

        <section className="welcome-capabilities" aria-labelledby="capabilities-title">
          <div className="section-intro">
            <span className="welcome-kicker">{t.capabilities}</span>
            <h2 id="capabilities-title">{t.capabilitiesTitle}</h2>
          </div>
          <div className="capability-grid">
            {t.capabilityItems.map(([number, title, description]) => (
              <article className="capability-card" key={number}>
                <span>{number}</span><h3>{title}</h3><p>{description}</p>
              </article>
            ))}
          </div>
        </section>
      </main>
      <PublicFooter />
    </div>
  );
}

export function InstructionsPage() {
  const { t } = useLanguage();
  return (
    <div className="welcome-shell">
      <PublicHeader />
      <main className="instructions-main">
        <section className="instructions-heading">
          <span className="welcome-kicker"><i /> {t.guide}</span>
          <h1>{t.guideTitle}</h1><p>{t.guideIntro}</p>
          <a className="welcome-primary" href="/planner">{t.openMap} <span>↗</span></a>
        </section>
        <section className="instruction-list" aria-label="Pasos para usar ARES">
          {t.steps.map(([number, title, description]) => (
            <article className="instruction-step" key={number}>
              <span className="step-number">{number}</span>
              <div><h2>{title}</h2><p>{description}</p></div>
            </article>
          ))}
        </section>
        <section className="instruction-notes">
          {t.notes.map(([title, description]) => <article key={title}><b>{title}</b><p>{description}</p></article>)}
        </section>
      </main>
      <PublicFooter />
    </div>
  );
}
