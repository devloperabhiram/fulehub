'use client';

import { useState, type ReactNode } from 'react';
import { AlertTriangle, Download, X } from 'lucide-react';

export function MeterBar({ label, value, max = 100, suffix = '%' }: { label: string; value: number; max?: number; suffix?: string }) {
  const pct = Math.min(100, Math.max(0, max ? (value / max) * 100 : 0));
  const tone = pct >= 85 ? 'crit' : pct >= 65 ? 'warn' : '';
  return (
    <div style={{ display: 'grid', gap: 6 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10 }}>
        <span>{label}</span>
        <strong className="mono">{value}{suffix}</strong>
      </div>
      <div className="meter-track">
        <div className={`meter-fill ${tone}`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

export function SparklineSvg({ values, height = 56, stroke = '#22d3ee' }: { values: number[]; height?: number; stroke?: string }) {
  const safe = values.length > 1 ? values : [0, ...(values.length ? values : [0])];
  const min = Math.min(...safe);
  const max = Math.max(...safe, min + 1);
  const width = 280;
  const points = safe
    .map((v, i) => {
      const x = (i / (safe.length - 1)) * width;
      const y = height - ((v - min) / (max - min)) * (height - 10) - 5;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
  const areaPoints = `0,${height} ${points} ${width},${height}`;

  return (
    <svg viewBox={`0 0 ${width} ${height}`} style={{ width: '100%', height, display: 'block' }} preserveAspectRatio="none">
      <polygon points={areaPoints} fill={stroke} fillOpacity={0.12} />
      <polyline fill="none" stroke={stroke} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" points={points} />
    </svg>
  );
}

export function BarChartSvg({
  items,
  height = 140,
  color = '#43b99a',
}: {
  items: Array<{ label: string; value: number }>;
  height?: number;
  color?: string;
}) {
  if (!items.length) {
    return <div className="inline-empty">No chart data recorded yet.</div>;
  }
  const max = Math.max(...items.map((i) => i.value), 1);
  return (
    <div style={{ display: 'grid', gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))`, gap: 8, alignItems: 'end', height }}>
      {items.map((item) => {
        const barH = Math.max(6, Math.round((item.value / max) * (height - 34)));
        return (
          <div key={item.label} style={{ display: 'grid', justifyItems: 'center', gap: 5 }}>
            <span className="mono" style={{ fontSize: 9, opacity: 0.78 }}>{item.value}</span>
            <div
              style={{
                width: '100%',
                maxWidth: 34,
                height: barH,
                borderRadius: '7px 7px 3px 3px',
                background: color,
                opacity: 0.88,
              }}
            />
            <span style={{ fontSize: 8.5, opacity: 0.72, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: '100%' }}>
              {item.label}
            </span>
          </div>
        );
      })}
    </div>
  );
}

export function ConfirmModal({
  open,
  title,
  description,
  confirmLabel = 'Confirm action',
  requiredPhrase,
  onCancel,
  onConfirm,
  busy = false,
}: {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  requiredPhrase?: string;
  onCancel: () => void;
  onConfirm: () => void;
  busy?: boolean;
}) {
  const [typed, setTyped] = useState('');
  if (!open) return null;
  const canConfirm = !requiredPhrase || typed.trim() === requiredPhrase;

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true">
      <div className="glass-card modal-panel">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <AlertTriangle size={20} color="#fbbf24" />
          <h3 style={{ margin: 0, fontSize: 15 }}>{title}</h3>
          <button type="button" className="icon-button" style={{ marginLeft: 'auto' }} onClick={onCancel}>
            <X size={16} />
          </button>
        </div>
        <p style={{ margin: 0, fontSize: 11, lineHeight: 1.6, opacity: 0.85 }}>{description}</p>
        {requiredPhrase ? (
          <label className="form-field">
            <span>Type <code className="mono">{requiredPhrase}</code> to authorise</span>
            <input value={typed} onChange={(e) => setTyped(e.target.value)} placeholder={requiredPhrase} />
          </label>
        ) : null}
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
          <button type="button" className="secondary-button" onClick={onCancel} disabled={busy}>
            Cancel
          </button>
          <button type="button" className="primary-button" onClick={onConfirm} disabled={!canConfirm || busy}>
            {busy ? 'Executing…' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

export function DetailDrawer({
  open,
  title,
  subtitle,
  onClose,
  children,
}: {
  open: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: ReactNode;
}) {
  if (!open) return null;
  return (
    <div className="drawer-backdrop" onClick={onClose}>
      <aside className="glass-card drawer-panel" onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 }}>
          <div>
            {subtitle ? <div className="eyebrow">{subtitle}</div> : null}
            <h2 style={{ margin: '5px 0 0', fontSize: 18 }}>{title}</h2>
          </div>
          <button type="button" className="icon-button" onClick={onClose} aria-label="Close drawer">
            <X size={17} />
          </button>
        </div>
        {children}
      </aside>
    </div>
  );
}

export function exportToCsv(filename: string, rows: Array<Record<string, unknown>>) {
  if (!rows.length) return;
  const headers = Object.keys(rows[0]);
  const csv = [
    headers.join(','),
    ...rows.map((row) =>
      headers
        .map((h) => {
          const val = row[h] === null || row[h] === undefined ? '' : typeof row[h] === 'object' ? JSON.stringify(row[h]) : String(row[h]);
          return `"${val.replace(/"/g, '""')}"`;
        })
        .join(','),
    ),
  ].join('\n');

  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function ExportCsvButton({ filename, rows }: { filename: string; rows: Array<Record<string, unknown>> }) {
  return (
    <button type="button" className="secondary-button small-button" onClick={() => exportToCsv(filename, rows)} disabled={!rows.length}>
      <Download size={13} />
      Export CSV
    </button>
  );
}
