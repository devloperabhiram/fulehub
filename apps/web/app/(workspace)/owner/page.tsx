import { BusinessRoleOverview } from '@/components/business-role-overview';

export default function OwnerPage() {
  return (
    <BusinessRoleOverview
      eyebrow="FUEL RETAIL / OWNER WORKSPACE"
      title="Your business at a glance"
      description="Your workspace is connected to your organisation and station records."
      scopeNote="Live organisation, station, and document vault records from PostgreSQL are active in this workspace."
    />
  );
}
