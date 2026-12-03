import { CompanyDirectoryPage } from "./CompanyDirectoryPage";
import { CompanyEntitlements } from "./SaasAdminPanels";

const CompanySupportPage = () => (
  <CompanyDirectoryPage
    title="Company support access"
    description="Start an audited support session with an isolated, temporary copy of company data."
    sectionTitle="Company support"
    emptyMessage="Register a company before starting a support session."
  >
    {(company) => <CompanyEntitlements company={company} section="support" />}
  </CompanyDirectoryPage>
);

export default CompanySupportPage;
