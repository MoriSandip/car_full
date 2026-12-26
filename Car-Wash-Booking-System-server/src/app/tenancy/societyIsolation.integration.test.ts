import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";
import jwt from "jsonwebtoken";
import { NextFunction, Request, RequestHandler, Response } from "express";
import mongoose, { Schema, Types } from "mongoose";
import auth from "../middlewares/auth";
import config from "../config";
import {
  currentTenantContext,
  applyTenantScope,
} from "./tenantContext";
import { USER_ROLE } from "../../modules/Auth/auth.constant";
import { User } from "../../modules/Auth/auth.model";
import { Worker } from "../../modules/Worker/worker.model";
import { Company } from "../../modules/Company/company.model";
import { Society } from "../../modules/Society/society.model";

type TRecord = {
  _id: Types.ObjectId;
  companyId: Types.ObjectId;
  societyId: Types.ObjectId;
  label: string;
};

const recordSchema = new Schema<TRecord>({
  companyId: { type: Schema.Types.ObjectId, required: true },
  societyId: { type: Schema.Types.ObjectId, required: true },
  label: { type: String, required: true },
});
applyTenantScope(recordSchema);
const ScopedRecord = mongoose.model<TRecord>(
  "SocietyIsolationIntegrationRecord",
  recordSchema,
);

const matchesFilter = (
  record: Record<string, unknown>,
  filter: Record<string, unknown>,
): boolean =>
  Object.entries(filter).every(([field, expected]) => {
    if (field === "$and" && Array.isArray(expected)) {
      return expected.every((item) =>
        matchesFilter(record, item as Record<string, unknown>),
      );
    }
    if (
      expected &&
      typeof expected === "object" &&
      "$in" in expected &&
      Array.isArray((expected as { $in: unknown[] }).$in)
    ) {
      return (expected as { $in: unknown[] }).$in.some(
        (value) => String(value) === String(record[field]),
      );
    }
    return String(record[field]) === String(expected);
  });

const makeRequest = (role: string, claim: Record<string, unknown>, path: string) => {
  const token = jwt.sign(
    { ...claim, role },
    String(config.jwt_access_secret || "society-isolation-test-secret"),
  );
  return {
    headers: { authorization: `Bearer ${token}` },
    get: () => undefined,
    originalUrl: path,
    method: "GET",
    ip: "127.0.0.1",
    body: {},
  } as unknown as Request;
};

const invokeAuth = (
  middleware: RequestHandler,
  request: Request,
  operation: () => Promise<unknown>,
) =>
  new Promise<{ value: unknown; context: ReturnType<typeof currentTenantContext> }>(
    (resolve, reject) => {
      const next = (error?: unknown) => {
        if (error) {
          reject(error);
          return;
        }
        const context = currentTenantContext();
        void operation().then(
          (value) => resolve({ value, context }),
          reject,
        );
      };
      middleware(request, {} as Response, next as NextFunction);
    },
  );

const mockScopedRecords = (
  t: TestContext,
  records: TRecord[],
) => {
  t.mock.method(
    ScopedRecord.collection,
    "find",
    ((filter: Record<string, unknown>) => ({
      toArray: async () =>
        records.filter((record) =>
          matchesFilter(
            record as unknown as Record<string, unknown>,
            filter,
          ),
        ),
    })) as never,
  );
  t.mock.method(
    ScopedRecord.collection,
    "aggregate",
    ((pipeline: Record<string, unknown>[]) => ({
        toArray: async () => {
          const matchStage = pipeline.find((stage) => "$match" in stage) as
            | { $match?: Record<string, unknown> }
            | undefined;
          return records.filter(
            (record) =>
              !matchStage?.$match ||
              matchesFilter(
                record as unknown as Record<string, unknown>,
                matchStage.$match,
              ),
          );
        },
    })) as never,
  );
  t.mock.method(
    ScopedRecord.collection,
    "updateOne",
    ((filter: Record<string, unknown>, update: Record<string, unknown>) => ({
      exec: async () => {
        const context = currentTenantContext();
        const record = records.find((item) =>
          String(item._id) === String(filter._id),
        );
        const nextSocietyId =
          typeof update.$set === "object" &&
          update.$set !== null &&
          "societyId" in update.$set
            ? (update.$set as Record<string, unknown>).societyId
            : record?.societyId;
        if (
          context?.societyIds &&
          nextSocietyId &&
          !context.societyIds.some(
            (societyId) => String(societyId) === String(nextSocietyId),
          )
        ) {
          throw new Error("Worker cannot move a record outside your scope");
        }
        return { acknowledged: true, matchedCount: record ? 1 : 0, modifiedCount: record ? 1 : 0 };
      },
    })) as never,
  );
};

test("company Admin reads all societies in its company but not another company", async (t) => {
  const companyId = new Types.ObjectId();
  const otherCompanyId = new Types.ObjectId();
  const societyA = new Types.ObjectId();
  const societyB = new Types.ObjectId();
  const otherSociety = new Types.ObjectId();
  const adminId = new Types.ObjectId();
  const records = [
    { _id: new Types.ObjectId(), companyId, societyId: societyA, label: "A" },
    { _id: new Types.ObjectId(), companyId, societyId: societyB, label: "B" },
    {
      _id: new Types.ObjectId(),
      companyId: otherCompanyId,
      societyId: otherSociety,
      label: "external",
    },
  ];
  mockScopedRecords(t, records);

  t.mock.method(User, "findById", async () => ({
    _id: adminId,
    name: "Company Admin",
    email: "admin@example.test",
    role: USER_ROLE.admin,
    companyId,
    isDeleted: false,
    userStatus: "active",
    sessionVersion: 0,
  }) as never);
  t.mock.method(
    Company,
    "findOne",
    () =>
      ({
        select: async () => ({ _id: companyId, features: {} }),
      }) as never,
  );

  const request = makeRequest(
    USER_ROLE.admin,
    { userId: String(adminId), sessionVersion: 0 },
    "/api/v1/settings/me/access",
  );
  const result = await invokeAuth(
    auth(USER_ROLE.admin),
    request,
    () => ScopedRecord.find({}).lean().exec(),
  );

  assert.equal(String(result.context?.companyId), String(companyId));
  assert.equal(result.context?.societyIds, undefined);
  assert.deepEqual(
    (result.value as TRecord[]).map((record) => record.label).sort(),
    ["A", "B"],
  );
});

test("Worker reads only assigned active societies and cannot move records across societies", async (t) => {
  const companyId = new Types.ObjectId();
  const otherCompanyId = new Types.ObjectId();
  const assignedSocietyId = new Types.ObjectId();
  const unassignedSocietyId = new Types.ObjectId();
  const otherCompanySocietyId = new Types.ObjectId();
  const workerId = new Types.ObjectId();
  const records = [
    {
      _id: new Types.ObjectId(),
      companyId,
      societyId: assignedSocietyId,
      label: "assigned",
    },
    {
      _id: new Types.ObjectId(),
      companyId,
      societyId: unassignedSocietyId,
      label: "unassigned",
    },
    {
      _id: new Types.ObjectId(),
      companyId: otherCompanyId,
      societyId: otherCompanySocietyId,
      label: "external",
    },
  ];
  mockScopedRecords(t, records);

  t.mock.method(Worker, "findById", async () => ({
    _id: workerId,
    companyId,
    societyIds: [assignedSocietyId],
    status: "ACTIVE",
    name: "Assigned Worker",
    email: "worker@example.test",
  }) as never);
  t.mock.method(
    Worker,
    "updateOne",
    async () =>
      ({
        acknowledged: true,
        matchedCount: 1,
        modifiedCount: 1,
      }) as never,
  );
  t.mock.method(
    Company,
    "findOne",
    () =>
      ({
        select: async () => ({ _id: companyId, features: {} }),
      }) as never,
  );
  t.mock.method(Society, "distinct", async () => [assignedSocietyId]);

  const request = makeRequest(
    "WORKER",
    { sub: String(workerId) },
    "/api/v1/worker/bookings",
  );
  const result = await invokeAuth(
    auth("WORKER"),
    request,
    async () => {
      const visible = await ScopedRecord.find({}).lean().exec();
      const aggregateVisible = await ScopedRecord.aggregate([]).exec();
      const unassigned = await ScopedRecord.find({
        societyId: unassignedSocietyId,
      }).lean().exec();
      await assert.rejects(
        ScopedRecord.updateOne(
          { _id: records[0]._id },
          { $set: { societyId: unassignedSocietyId } },
        ).exec(),
        /outside your scope/,
      );
      return { visible, aggregateVisible, unassigned };
    },
  );

  assert.equal(String(result.context?.companyId), String(companyId));
  assert.deepEqual(
    result.context?.societyIds?.map(String),
    [String(assignedSocietyId)],
  );
  assert.deepEqual(
    (result.value as { visible: TRecord[] }).visible.map(
      (record) => record.label,
    ),
    ["assigned"],
  );
  assert.deepEqual(
    (result.value as { aggregateVisible: TRecord[] }).aggregateVisible.map(
      (record) => record.label,
    ),
    ["assigned"],
  );
  assert.deepEqual(
    (result.value as { unassigned: TRecord[] }).unassigned,
    [],
  );
});
