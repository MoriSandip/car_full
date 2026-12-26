import { CompanyDirectoryPage } from "./CompanyDirectoryPage";
import { CompanyEntitlements } from "./SaasAdminPanels";

const CompanyFeaturesPage = () => (
  <CompanyDirectoryPage
    title="Company feature access"
    description="Enable or disable platform modules for individual company workspaces."
    sectionTitle="Feature access"
    emptyMessage="Register a company before configuring feature access."
  >
    {(company) => <CompanyEntitlements company={company} section="features" />}
  </CompanyDirectoryPage>
);

export default CompanyFeaturesPage;
