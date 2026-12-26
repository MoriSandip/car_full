import { createContext, useContext } from "react";

export const SupportModeReadOnlyContext = createContext(false);

export const useSupportReadOnly = () =>
  useContext(SupportModeReadOnlyContext);
