'use client';

import { BookOpen, Cpu, Database, Rocket, ShieldCheck } from 'lucide-react';
import { PageHeader } from '@/components/ui';

const docs = [
  {
    icon: Cpu,
    category: 'SYSTEM ARCHITECTURE',
    title: 'Control Plane & Multi-Engine Topology',
    body: 'FUELVERSE separates business administration (Super Admin & Tenant workspaces) from technical operations (Developer Command Centre). Next.js proxies authenticated requests via HTTP-only cookies to the NestJS API, backed by PostgreSQL as the primary transactional ledger and Firebase for Auth, Firestore, RTDB, and Storage.',
  },
  {
    icon: Database,
    category: 'DATABASE & MIGRATIONS',
    title: 'PostgreSQL Schema & Tamper-Resistant Audit',
    body: 'Run database migrations with `npm run db:migrate`. The audit_logs table enforces append-only integrity via a PostgreSQL BEFORE UPDATE OR DELETE trigger and a SHA-256 hash chain.',
  },
  {
    icon: ShieldCheck,
    category: 'SECURITY & AUTH',
    title: 'Firebase Email & RBAC Isolation',
    body: 'Platform roles (SUPER_ADMIN, DEVELOPER, ADMIN) are strictly isolated via GlobalRolesGuard. Firebase Authentication powers verified email changes, email verification, password resets, and OAuth linking without exposing service secrets.',
  },
  {
    icon: Rocket,
    category: 'DEPLOYMENT & DR',
    title: 'Production Release & Recovery Gates',
    body: 'Production deployments require explicit release approval, pre-deployment backup verification, and a declared rollback target. Disaster recovery restores require verified backup checksums and typed confirmation.',
  },
];

export default function DeveloperDocsPage() {
  return (
    <div className="page-stack">
      <PageHeader
        eyebrow="ADMINISTRATION / DOCUMENTATION & RESOURCES"
        title="Technical Runbooks & Architecture"
        description="Internal engineering guides covering architecture, database migrations, engine probes, security boundaries, and deployments."
      />
      <div className="content-grid two-columns">
        {docs.map((doc) => {
          const Icon = doc.icon;
          return (
            <section className="glass-card content-card" key={doc.title}>
              <div className="section-title-row">
                <div>
                  <div className="eyebrow">{doc.category}</div>
                  <h2>{doc.title}</h2>
                </div>
                <Icon size={18} className="section-title-icon" />
              </div>
              <p style={{ margin: 0, fontSize: 11, lineHeight: 1.75, opacity: 0.85 }}>{doc.body}</p>
            </section>
          );
        })}
      </div>
      <div className="data-note"><BookOpen size={15} /><span>API endpoints are live-documented in Backend &amp; API Management → Endpoint Explorer.</span></div>
    </div>
  );
}
