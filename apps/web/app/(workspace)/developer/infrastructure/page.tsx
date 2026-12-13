'use client';

import { useEffect, useState } from 'react';
import { HardDrive, Network, RefreshCw, Server } from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { ErrorCard, LoadingCard, PageHeader, StatCard, StatusBadge } from '@/components/ui';
import { MeterBar } from '@/components/enterprise-ui';

type Infra = {
  host: { hostname: string; platform: string; cpuModel: string; cpuCores: number; loadAvg: number[]; osUptimeSeconds: number; processUptimeSeconds: number };
  resources: { cpuUsagePct: number; ramUsagePct: number; ramUsedMb: number; ramTotalMb: number; diskUsagePct: number; diskUsedGb: number; diskTotalGb: number };
  process: { pid: number; nodeVersion: string; rssMb: number; heapUsedMb: number; heapTotalMb: number };
  ports: Array<{ port: number; service: string; protocol: string; status: string }>;
  networkInterfaces: Array<{ name: string; family: string; address: string; mac: string }>;
};

export default function DeveloperInfrastructurePage() {
  const [data, setData] = useState<Infra | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function load() {
    setLoading(true);
    try {
      setData(await apiRequest<Infra>('developer/infrastructure'));
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load infrastructure telemetry.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void load(); }, []);

  return (
    <div className="page-stack">
      <PageHeader
        eyebrow="OPERATIONS / INFRASTRUCTURE MANAGEMENT"
        title="Server & Infrastructure Telemetry"
        description="Live host specifications, memory & disk allocation, active ports, process heap metrics, and network interfaces."
        action={<button className="secondary-button" onClick={() => void load()} disabled={loading}><RefreshCw size={15} />Refresh</button>}
      />
      {error ? <ErrorCard message={error} /> : null}
      {loading && !data ? <LoadingCard label="Inspecting host infrastructure" /> : null}
      {data ? (
        <>
          <div className="stats-grid">
            <StatCard label="Host & cores" value={`${data.host.cpuCores} cores`} detail={data.host.hostname} icon={<Server size={19} />} tone="mint" />
            <StatCard label="Process RSS / Heap" value={`${data.process.rssMb} MB`} detail={`Heap ${data.process.heapUsedMb}/${data.process.heapTotalMb} MB · PID ${data.process.pid}`} icon={<HardDrive size={19} />} tone="blue" />
            <StatCard label="Process uptime" value={`${data.host.processUptimeSeconds}s`} detail={`OS uptime ${Math.floor(data.host.osUptimeSeconds / 3600)}h`} icon={<Server size={19} />} tone="violet" />
            <StatCard label="Disk utilisation" value={`${data.resources.diskUsagePct}%`} detail={`${data.resources.diskUsedGb} / ${data.resources.diskTotalGb} GB`} icon={<HardDrive size={19} />} tone="amber" />
          </div>

          <div className="content-grid two-columns">
            <section className="glass-card content-card">
              <div className="section-title-row"><div><div className="eyebrow">RESOURCE ALLOCATION</div><h2>Host &amp; environment</h2><p>{data.host.platform} · {data.host.cpuModel}</p></div><Server size={18} className="section-title-icon" /></div>
              <div style={{ display: 'grid', gap: 14 }}>
                <MeterBar label="CPU Load" value={data.resources.cpuUsagePct} />
                <MeterBar label={`RAM (${data.resources.ramUsedMb} / ${data.resources.ramTotalMb} MB)`} value={data.resources.ramUsagePct} />
                <MeterBar label={`Storage (${data.resources.diskUsedGb} / ${data.resources.diskTotalGb} GB)`} value={data.resources.diskUsagePct} />
              </div>
            </section>

            <section className="glass-card content-card table-panel">
              <div className="section-title-row"><div><div className="eyebrow">PORT MONITORING</div><h2>Service bindings</h2></div><Network size={18} className="section-title-icon" /></div>
              <div className="table-wrap">
                <table className="data-table">
                  <thead><tr><th>Port</th><th>Service</th><th>Protocol</th><th>Status</th></tr></thead>
                  <tbody>
                    {data.ports.map((p) => (
                      <tr key={p.port}>
                        <td className="mono"><strong>:{p.port}</strong></td>
                        <td>{p.service}</td>
                        <td className="mono">{p.protocol}</td>
                        <td><StatusBadge status="healthy" /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </div>

          <section className="glass-card content-card table-panel">
            <div className="section-title-row"><div><div className="eyebrow">NETWORK MONITORING</div><h2>Network interfaces</h2></div></div>
            <div className="table-wrap">
              <table className="data-table">
                <thead><tr><th>Interface</th><th>Family</th><th>Address</th><th>MAC</th></tr></thead>
                <tbody>
                  {data.networkInterfaces.map((n, idx) => (
                    <tr key={`${n.name}-${idx}`}>
                      <td><strong>{n.name}</strong></td>
                      <td className="mono">{n.family}</td>
                      <td className="mono">{n.address}</td>
                      <td className="mono">{n.mac}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      ) : null}
    </div>
  );
}
