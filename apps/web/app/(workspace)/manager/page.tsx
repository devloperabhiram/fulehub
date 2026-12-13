import { BusinessRoleOverview } from '@/components/business-role-overview';

export default function ManagerPage() {
  return (
    <BusinessRoleOverview
      eyebrow="STATION OPERATIONS / MANAGER WORKSPACE"
      title="Station operations overview"
      description="Live organisation and station scope assigned to your Station Manager account."
      scopeNote="Shift scheduling, nozzle management, tank reconciliation, document vault and workspace preferences are managed from your station workspace."
    />
  );
}
