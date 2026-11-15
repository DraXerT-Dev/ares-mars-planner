import React from "react";
import { useLanguage } from "../i18n";

export function SectionTitle({ number, children }) {
  return <div className="section-title"><span>{number}</span> {children}</div>;
}

export function LayerToggle({ icon, iconClass, label, description, checked, onChange }) {
  return (
    <label className="layer-row">
      <span className={`layer-icon ${iconClass}`}>{icon}</span>
      <span className="layer-copy"><b>{label}</b><small>{description}</small></span>
      <input type="checkbox" checked={checked} onChange={event => onChange(event.target.checked)} />
      <span className="switch" />
    </label>
  );
}

export function Metric({ id, icon, color, label, children }) {
  return <div className="metric-row"><span className={`metric-icon ${color}`}>{icon}</span><span className="metric-label">{label}</span><b id={id}>{children}</b></div>;
}

export function Segment({ segment, index }) {
  const { t } = useLanguage();
  const emergency = segment.tipo === "EMERGENCIA_O2";
  const refill = segment.tipo === "RECARGA_O2";
  const color = emergency ? "#ff7569" : refill ? "#80aaff" : "#f3925c";
  const title = emergency ? t.emergencyReturn : refill ? t.refillReturn : `${t.segment} ${index + 1}`;
  const destination = Array.isArray(segment.destino) ? segment.destino.join(", ") : "—";
  return (
    <article className="segment-item" style={{ borderLeftColor: color }}>
      <b>{title}</b>
      <small>{Number(segment.distancia_m || 0).toFixed(0)} m · O₂ {Number(segment.o2_consumido_pct || 0).toFixed(1)} % · {t.radiationShort} {Number(segment.radiacion_mSv || 0).toFixed(3)} · {t.destination} {destination}</small>
    </article>
  );
}
