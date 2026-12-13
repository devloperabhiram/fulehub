'use client';

import type { ReactNode } from 'react';
import { ShieldCheck } from 'lucide-react';

export function GuardrailBanner({ title, detail }: { title: string; detail: string }) {
  return (
    <div className="data-note" style={{ alignItems: 'center' }}>
      <ShieldCheck size={16} />
      <div>
        <strong style={{ color: 'inherit', marginRight: 6 }}>{title}:</strong>
        <span>{detail}</span>
      </div>
    </div>
  );
}

export function EvidenceGrid({ items }: { items: Array<{ label: string; value: string; source?: string }> }) {
  return (
    <div className="snapshot-list">
      {items.map((item) => (
        <div key={item.label} style={{ gap: 12 }}>
          <div>
            <span>{item.label}</span>
            {item.source ? <span className="table-subline mono">{item.source}</span> : null}
          </div>
          <strong className="mono" style={{ textAlign: 'right', fontSize: 11 }}>{item.value}</strong>
        </div>
      ))}
    </div>
  );
}

export function ResponsiveSection({
  eyebrow,
  title,
  description,
  icon,
  children,
}: {
  eyebrow: string;
  title: string;
  description?: string;
  icon?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="glass-card content-card">
      <div className="section-title-row">
        <div>
          <div className="eyebrow">{eyebrow}</div>
          <h2>{title}</h2>
          {description ? <p>{description}</p> : null}
        </div>
        {icon ? <div className="section-title-icon">{icon}</div> : null}
      </div>
      {children}
    </section>
  );
}
