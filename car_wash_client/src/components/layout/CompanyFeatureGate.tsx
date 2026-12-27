import type { ReactNode } from "react";
import {
  useGetMyCompanyFeaturesQuery,
  type CompanyFeatures,
} from "@/redux/features/settings/settingsApi";

type CompanyFeatureKey = keyof CompanyFeatures;

export const CompanyFeatureGate = ({
  feature,
  children,
}: {
  feature: CompanyFeatureKey;
  children: ReactNode;
}) => {
  const { data } = useGetMyCompanyFeaturesQuery();
  if (data?.data?.features?.[feature] === false) return null;
  return <>{children}</>;
};
