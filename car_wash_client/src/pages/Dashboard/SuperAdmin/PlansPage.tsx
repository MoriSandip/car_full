import { PlanCatalog } from "./SaasAdminPanels";
import { SuperAdminPageHeader } from "./SuperAdminRouteGuard";

const PlansPage = () => (
  <main className="space-y-6 px-4 py-4 sm:px-6 lg:px-14">
    <SuperAdminPageHeader
      title="Platform plans"
      description="Create and maintain subscription plans, pricing, quotas and included modules."
    />
    <PlanCatalog />
  </main>
);

export default PlansPage;
