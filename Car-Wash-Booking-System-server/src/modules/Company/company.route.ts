import { Router } from "express";
import auth from "../../app/middlewares/auth";
import validateRequest from "../../app/middlewares/validateRequest";
import { CompanyController } from "./company.controller";
import { CompanyValidation } from "./company.validation";

const router = Router();

router.post(
  "/support-requests",
  auth("admin"),
  validateRequest(CompanyValidation.createSupportRequestSchema),
  CompanyController.createSupportRequest,
);
router.get(
  "/support-requests/mine",
  auth("admin"),
  validateRequest(CompanyValidation.mySupportRequestListSchema),
  CompanyController.listMySupportRequests,
);
router.post(
  "/support-requests/mine/:id/close",
  auth("admin"),
  validateRequest(CompanyValidation.supportRequestIdSchema),
  CompanyController.closeMySupportRequest,
);
router.post(
  "/support-requests/mine/:id/reopen",
  auth("admin"),
  validateRequest(CompanyValidation.supportRequestReopenSchema),
  CompanyController.reopenMySupportRequest,
);
router.get(
  "/support-requests",
  auth("superadmin"),
  validateRequest(CompanyValidation.supportRequestListSchema),
  CompanyController.listSupportRequests,
);
router.post(
  "/support-requests/:id/session",
  auth("superadmin"),
  validateRequest(CompanyValidation.supportSessionParamsSchema),
  CompanyController.startSupportSession,
);
router.patch(
  "/support-requests/:id/resolve",
  auth("superadmin"),
  validateRequest(CompanyValidation.supportRequestIdSchema),
  CompanyController.resolveSupportRequest,
);

router.post(
  "/deletion-requests",
  auth("admin"),
  validateRequest(CompanyValidation.createDataDeletionRequestSchema),
  CompanyController.createDataDeletionRequest,
);
router.get(
  "/deletion-requests/mine",
  auth("admin"),
  validateRequest(CompanyValidation.dataDeletionListSchema),
  CompanyController.listMyDataDeletionRequests,
);
router.post(
  "/deletion-requests/mine/:id/cancel",
  auth("admin"),
  validateRequest(CompanyValidation.dataDeletionRequestIdSchema),
  CompanyController.cancelMyDataDeletionRequest,
);
router.get(
  "/deletion-requests",
  auth("superadmin"),
  validateRequest(CompanyValidation.dataDeletionListSchema),
  CompanyController.listDataDeletionRequests,
);
router.patch(
  "/deletion-requests/:id/approve",
  auth("superadmin"),
  validateRequest(CompanyValidation.dataDeletionReviewSchema),
  CompanyController.approveDataDeletionRequest,
);
router.patch(
  "/deletion-requests/:id/reject",
  auth("superadmin"),
  validateRequest(CompanyValidation.dataDeletionReviewSchema),
  CompanyController.rejectDataDeletionRequest,
);

router.get("/public", CompanyController.listActiveCompaniesForRegistration);
router.get("/branding", CompanyController.getPublicBranding);
router.get(
  "/me",
  auth("admin", "CUSTOMER", "WORKER"),
  CompanyController.getMyCompany,
);
router.get(
  "/me/features",
  auth("admin", "CUSTOMER", "WORKER"),
  CompanyController.getMyFeatures,
);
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
