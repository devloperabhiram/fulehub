import { BusinessRoleOverview } from '@/components/business-role-overview';

export default function SupervisorPage() {
  return (
    <BusinessRoleOverview
      eyebrow="SHIFT CONTROL / SUPERVISOR WORKSPACE"
      title="Shift supervision overview"
      description="Assigned organisation and station records for your Supervisor account."
      scopeNote="Shift opening handovers, nozzle totalizer verification and safety & shift evidence documents are managed via your supervisor workspace and Document Vault."
    />
  );
}
