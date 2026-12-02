import { CompanyDirectoryPage } from "./CompanyDirectoryPage";
import { CompanyEntitlements } from "./SaasAdminPanels";

const CompanySupportPage = () => (
  <CompanyDirectoryPage
    title="Company support access"
    description="Start an audited, read-only support session for a company workspace."
    sectionTitle="Support access"
    emptyMessage="Register a company before starting a support session."
  >
    {(company) => <CompanyEntitlements company={company} section="support" />}
  </CompanyDirectoryPage>
);

export default CompanySupportPage;
