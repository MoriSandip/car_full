import { URL } from "node:url";

export const assertMutationEnvironment = () => {
  if (process.env.E2E_MUTATIONS_ALLOWED?.toLowerCase() !== "true") {
    throw new Error(
      "Mutation automation is disabled. Set E2E_MUTATIONS_ALLOWED=true only in a disposable environment.",
    );
  }

  const targets = [
    process.env.E2E_BASE_URL ?? "http://localhost:5173",
    process.env.E2E_API_BASE_URL ?? "http://localhost:5000/api/v1",
  ];
  const allowlist = new Set(
    (process.env.E2E_MUTATION_HOST_ALLOWLIST ??
      "localhost,127.0.0.1")
      .split(",")
      .map((host) => host.trim().toLowerCase())
      .filter(Boolean),
  );

  for (const target of targets) {
    let host: string;
    try {
      host = new URL(target).hostname.toLowerCase();
    } catch {
      throw new Error(`Invalid automation target URL: ${target}`);
    }
    if (!allowlist.has(host)) {
      throw new Error(
        `Refusing mutation automation against host "${host}". Use a disposable host and update E2E_MUTATION_HOST_ALLOWLIST explicitly.`,
      );
    }
  }

  if (!process.env.E2E_TEST_RUN_ID?.trim()) {
    throw new Error(
      "E2E_TEST_RUN_ID is required so every mutation uses unique disposable data.",
    );
  }
};
