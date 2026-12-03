import { type ReactNode } from "react";
import {
  SupportModeReadOnlyContext,
  useSupportReadOnly,
} from "./SupportModeReadOnlyContext";

export const SupportModeProvider = ({
  readOnly,
  children,
}: {
  readOnly: boolean;
  children: ReactNode;
}) => (
  <SupportModeReadOnlyContext.Provider value={readOnly}>
    {children}
  </SupportModeReadOnlyContext.Provider>
);

export const SupportWriteAction = ({
  children,
}: {
  children: ReactNode;
}) => {
  const readOnly = useSupportReadOnly();
  return readOnly ? null : children;
};
