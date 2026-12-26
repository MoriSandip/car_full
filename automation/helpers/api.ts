import type { APIRequestContext } from "@playwright/test";

export type TestRole = "admin" | "customer" | "worker" | "superadmin";

type LoginResult = {
  accessToken: string;
};

export const apiBaseUrl =
  process.env.E2E_API_BASE_URL ?? "http://localhost:5000/api/v1";

export const loginByApi = async (
  request: APIRequestContext,
  role: TestRole,
): Promise<LoginResult> => {
  const fields: Record<TestRole, { email?: string; password?: string }> = {
    admin: {
      email: process.env.E2E_ADMIN_EMAIL,
      password: process.env.E2E_ADMIN_PASSWORD,
    },
    customer: {
      email: process.env.E2E_CUSTOMER_EMAIL,
      password: process.env.E2E_CUSTOMER_PASSWORD,
    },
    worker: {
      email: process.env.E2E_WORKER_EMAIL,
      password: process.env.E2E_WORKER_PASSWORD,
    },
    superadmin: {
      email: process.env.E2E_SUPERADMIN_EMAIL,
      password: process.env.E2E_SUPERADMIN_PASSWORD,
    },
  };
  const credential = fields[role];
  if (!credential.email || !credential.password) {
    throw new Error(`Missing API credentials for ${role}.`);
  }

  const path =
    role === "superadmin"
      ? "/auth/super-admin/login"
      : role === "customer"
        ? "/customers/login"
        : role === "worker"
          ? "/workers/login"
          : "/auth/login";
  const response = await request.post(`${apiBaseUrl}${path}`, {
    data: {
      email: credential.email,
      password: credential.password,
    },
  });
  if (!response.ok()) {
    throw new Error(
      `${role} API login failed (${response.status()}): ${await response.text()}`,
    );
  }
  const body = (await response.json()) as {
    data?: { accessToken?: string };
  };
  if (!body.data?.accessToken) {
    throw new Error(`${role} API login did not return an access token.`);
  }
  return { accessToken: body.data.accessToken };
};

export const authenticatedApi = async (
  request: APIRequestContext,
  role: TestRole,
) => {
  const login = await loginByApi(request, role);
  return {
    token: login.accessToken,
    headers: {
      authorization: `Bearer ${login.accessToken}`,
      "x-client-platform": "web",
    },
  };
};
