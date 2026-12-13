'use client';

import { useEffect, useState } from 'react';
import { GitBranch, Package, RefreshCw } from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { ErrorCard, LoadingCard, PageHeader, StatusBadge } from '@/components/ui';

type VersionPayload = {
  currentVersion: string;
  git: {
    available: boolean;
    branch?: string;
    reason?: string;
    commits?: Array<{ sha: string; author: string; date: string; message: string }>;
  };
  packages: Array<{ name: string; version: string; dependencies: Record<string, string> }>;
  releases: Array<{ id: string; version: string; environment: string; status: string; createdAt: string }>;
};

export default function DeveloperVersionsPage() {
  const [data, setData] = useState<VersionPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function load() {
    setLoading(true);
    try {
      setData(await apiRequest<VersionPayload>('developer/versions'));
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load code and version info.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void load(); }, []);

  return (
    <div className="page-stack">
      <PageHeader
        eyebrow="ENGINEERING / CODE & VERSION MANAGEMENT"
        title="Code, Git & Dependencies"
        description="Inspect current build version, Git repository branch & commit log, workspace package dependencies, and release history."
        action={<button className="secondary-button" onClick={() => void load()} disabled={loading}><RefreshCw size={15} />Refresh</button>}
      />
      {error ? <ErrorCard message={error} /> : null}
      {loading && !data ? <LoadingCard label="Inspecting repository and dependency manifests" /> : null}
      {data ? (
        <>
          <div className="content-grid two-columns">
            <section className="glass-card content-card">
              <div className="section-title-row"><div><div className="eyebrow">GIT REPOSITORY</div><h2>{data.git.available ? `Branch: ${data.git.branch}` : 'Git not connected'}</h2><p>{data.git.available ? 'Live commits read from local repository.' : data.git.reason}</p></div><GitBranch size={18} className="section-title-icon" /></div>
              {data.git.commits?.length ? (
                <div className="table-wrap">
                  <table className="data-table">
                    <thead><tr><th>SHA</th><th>Author</th><th>Commit</th></tr></thead>
                    <tbody>
                      {data.git.commits.map((c) => (
                        <tr key={c.sha}>
                          <td className="mono"><strong>{c.sha}</strong></td>
                          <td>{c.author}</td>
                          <td>{c.message}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : <div className="inline-empty">Connect a Git repository to view commit history.</div>}
            </section>

            <section className="glass-card content-card">
              <div className="section-title-row"><div><div className="eyebrow">RELEASE HISTORY</div><h2>Current build v{data.currentVersion}</h2></div></div>
              {data.releases.length === 0 ? <div className="inline-empty">No deployments recorded yet in Deployment &amp; Release Centre.</div> : (
                <div className="table-wrap">
                  <table className="data-table">
                    <thead><tr><th>Version</th><th>Env</th><th>Status</th><th>Date</th></tr></thead>
                    <tbody>
                      {data.releases.map((r) => (
                        <tr key={r.id}>
                          <td className="mono"><strong>{r.version}</strong></td>
                          <td>{r.environment}</td>
                          <td><StatusBadge status={r.status} /></td>
                          <td className="mono">{new Date(r.createdAt).toLocaleDateString()}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>

          <div className="content-grid two-columns">
            {data.packages.map((pkg) => (
              <section className="glass-card content-card table-panel" key={pkg.name}>
                <div className="section-title-row"><div><div className="eyebrow">PACKAGE MANIFEST</div><h2>{pkg.name} ({pkg.version})</h2></div><Package size={18} className="section-title-icon" /></div>
                <div className="table-wrap">
                  <table className="data-table">
                    <thead><tr><th>Package</th><th>Version range</th></tr></thead>
                    <tbody>
                      {Object.entries(pkg.dependencies).map(([name, ver]) => (
                        <tr key={name}><td className="mono">{name}</td><td className="mono">{ver}</td></tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            ))}
          </div>
        </>
      ) : null}
    </div>
  );
}
