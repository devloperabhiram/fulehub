import type { ReactNode } from 'react';
import { ArrowUpRight, CircleAlert, LoaderCircle } from 'lucide-react';

export function PageHeader({ eyebrow, title, description, action }: { eyebrow: string; title: string; description: string; action?: ReactNode }) {
  return (
    <div className="page-heading">
      <div>
        <div className="eyebrow">{eyebrow}</div>
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
      {action ? <div className="heading-action">{action}</div> : null}
    </div>
  );
}

export function StatCard({ label, value, detail, icon, tone = 'mint' }: { label: string; value: string | number; detail: string; icon: ReactNode; tone?: 'mint' | 'blue' | 'amber' | 'violet' }) {
  return (
    <section className="stat-card glass-card">
      <div className={`stat-icon ${tone}`}>{icon}</div>
      <div className="stat-label">{label}</div>
      <div className="stat-value">{value}</div>
      <div className="stat-detail">{detail}</div>
    </section>
  );
}

export function LoadingCard({ label = 'Loading live data' }: { label?: string }) {
  return <div className="notice-card"><LoaderCircle className="spin" size={18} />{label}</div>;
}

export function ErrorCard({ message }: { message: string }) {
  return <div className="notice-card error-card"><CircleAlert size={18} /><span>{message}</span></div>;
}

export function EmptyState({ title, description }: { title: string; description: string }) {
  return <div className="empty-state"><div className="empty-icon"><ArrowUpRight size={20} /></div><strong>{title}</strong><p>{description}</p></div>;
}

export function StatusBadge({ status }: { status: string }) {
  const normalized = status.toLowerCase().replaceAll('_', '-');
  return <span className={`status-badge ${normalized}`}>{status.replaceAll('_', ' ')}</span>;
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="form-field"><span>{label}</span>{children}</label>;
}
