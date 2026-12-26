import { CompanyDirectoryPage } from "./CompanyDirectoryPage";
import { CompanyEntitlements } from "./SaasAdminPanels";

const CompanySubscriptionsPage = () => (
  <CompanyDirectoryPage
    title="Company subscriptions"
    description="Assign a plan, set subscription/payment status and review quota usage for each company."
    sectionTitle="Company subscription records"
    emptyMessage="Register a company before assigning a subscription."
  >
    {(company) => (
      <CompanyEntitlements company={company} section="subscription" />
    )}
  </CompanyDirectoryPage>
);

export default CompanySubscriptionsPage;
