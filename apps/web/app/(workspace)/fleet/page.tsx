import { BusinessRoleOverview } from '@/components/business-role-overview';

export default function FleetPage() {
  return (
    <BusinessRoleOverview
      eyebrow="TRANSPORTER PORTAL / FLEET CUSTOMER"
      title="Fleet account overview"
      description="Connected fuel retail organisations and stations serving your fleet account."
      scopeNote="Vehicle-wise credit limits, driver records, digital credit slips and monthly fleet statements connect to your fleet account."
    />
  );
}
