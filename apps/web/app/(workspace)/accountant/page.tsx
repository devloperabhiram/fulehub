import { BusinessRoleOverview } from '@/components/business-role-overview';

export default function AccountantPage() {
  return (
    <BusinessRoleOverview
      eyebrow="FINANCE & ERP / ACCOUNTANT WORKSPACE"
      title="Accounting & reconciliation"
      description="Authorised organisation and station scope for your Accountant role."
      scopeNote="Authoritative PostgreSQL accounting scope with Invoice & Receipt attachments available in the Document Vault."
    />
  );
}
