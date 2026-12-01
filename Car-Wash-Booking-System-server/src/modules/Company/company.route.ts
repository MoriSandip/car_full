import { Router } from "express";
import auth from "../../app/middlewares/auth";
import validateRequest from "../../app/middlewares/validateRequest";
import { CompanyController } from "./company.controller";
import { CompanyValidation } from "./company.validation";

const router = Router();

router.get("/public", CompanyController.listActiveCompaniesForRegistration);
router.get("/branding", CompanyController.getPublicBranding);
router.get(
  "/reports/export",
  auth("admin"),
  validateRequest(CompanyValidation.companyReportsSchema),
  CompanyController.exportCompanyReports,
);
router.get(
  "/reports",
  auth("admin"),
  validateRequest(CompanyValidation.companyReportsSchema),
  CompanyController.getCompanyReports,
);
router.get("/plans", auth("admin"), CompanyController.listPlans);
router.post(
  "/plans",
  auth("admin"),
  validateRequest(CompanyValidation.createPlanSchema),
  CompanyController.createPlan,
);
router.patch(
  "/plans/:id",
  auth("admin"),
  validateRequest(CompanyValidation.updatePlanSchema),
  CompanyController.updatePlan,
);
router.post(
  "/support-sessions/exit",
  auth("admin"),
  CompanyController.endSupportSession,
);
router.get("/overview", auth("admin"), CompanyController.getPlatformOverview);
router.get("/", auth("admin"), CompanyController.listCompanies);
router.post(
  "/",
  auth("admin"),
  validateRequest(CompanyValidation.createCompanySchema),
  CompanyController.createCompany,
);
router.patch(
  "/:id/subscription",
  auth("admin"),
  validateRequest(CompanyValidation.updateSubscriptionSchema),
  CompanyController.updateSubscription,
);
router.patch(
  "/:id/features",
  auth("admin"),
  validateRequest(CompanyValidation.updateFeaturesSchema),
  CompanyController.updateCompanyFeatures,
);
router.patch(
  "/:id/branding",
  auth("admin"),
  validateRequest(CompanyValidation.updateBrandingSchema),
  CompanyController.updateCompanyBranding,
);
router.post(
  "/:id/support-sessions",
  auth("admin"),
  validateRequest(CompanyValidation.supportSessionParamsSchema),
  CompanyController.startSupportSession,
);
router.post(
  "/:id/imports/:type",
  auth("admin"),
  validateRequest(CompanyValidation.companyImportSchema),
  CompanyController.importCompanyData,
);
router.patch(
  "/:id/status",
  auth("admin"),
  validateRequest(CompanyValidation.updateCompanyStatusSchema),
  CompanyController.updateCompanyStatus,
);

export const companyRoute = router;
