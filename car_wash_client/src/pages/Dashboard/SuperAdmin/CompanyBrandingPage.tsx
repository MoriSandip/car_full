import { CompanyDirectoryPage } from "./CompanyDirectoryPage";
import { CompanyBrandingForm } from "./SaasAdminPanels";

const CompanyBrandingPage = () => (
  <CompanyDirectoryPage
    title="Company branding"
    description="Configure the customer-facing name, logo and support details for each company."
    sectionTitle="Branding settings"
    emptyMessage="Register a company before configuring its branding."
  >
    {(company) => <CompanyBrandingForm company={company} />}
  </CompanyDirectoryPage>
);

export default CompanyBrandingPage;
