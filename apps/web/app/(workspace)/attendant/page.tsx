import { BusinessRoleOverview } from '@/components/business-role-overview';

export default function AttendantPage() {
  return (
    <BusinessRoleOverview
      eyebrow="FORECOURT / FUEL ATTENDANT WORKSPACE"
      title="Attendant duty overview"
      description="Your active station membership and shift readiness."
      scopeNote="Nozzle shift entries, credit slip issuance and forecourt shift modules connect to your assigned station scope."
    />
  );
}
