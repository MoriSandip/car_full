import { AsyncLocalStorage } from "node:async_hooks";
import { Document, Query, Schema, Types } from "mongoose";

type TenantContext = {
  companyId?: Types.ObjectId;
  societyIds?: Types.ObjectId[];
  isSuperAdmin?: boolean;
  supportMode?: boolean;
  supportSessionId?: Types.ObjectId;
  supportPage?: string;
  supportEditAllowed?: boolean;
};

type TenantScopeOptions = {
  societyIdField?: string;
  societyIdsField?: string;
  disableSocietyScope?: boolean;
  includeUnassignedSocietyIds?: boolean;
};

const tenantContext = new AsyncLocalStorage<TenantContext>();
const supportSandboxSchemas = new WeakMap<Schema, { includeGlobal?: boolean }>();
const supportSandboxCollectionNames = new Set<string>();

export const runWithTenantContext = <T>(
  context: TenantContext,
  callback: () => T,
) => tenantContext.run(context, callback);

export const currentTenantContext = () => tenantContext.getStore();

export const getSupportSandboxCollectionName = (
  collectionName: string,
  sessionId: Types.ObjectId | string,
) => `support_${String(sessionId)}_${collectionName}`;

export const registerSupportSandboxSchema = (
  schema: Schema,
  options: { includeGlobal?: boolean } = {},
) => {
  supportSandboxSchemas.set(schema, options);
};

export const getSupportSandboxSchemaOptions = (schema: Schema) =>
  supportSandboxSchemas.get(schema);

export const registerSupportSandboxCollection = (collectionName: string) => {
  supportSandboxCollectionNames.add(collectionName);
};

export const rewriteSupportAggregationPipeline = (
  pipeline: unknown[],
  sessionId: Types.ObjectId,
) => {
  for (const stage of pipeline) {
    if (!stage || typeof stage !== "object" || Array.isArray(stage)) continue;
    for (const [operator, body] of Object.entries(stage)) {
      if (operator === "$unionWith" && typeof body === "string") {
        if (supportSandboxCollectionNames.has(body)) {
          (stage as Record<string, unknown>)[operator] =
            getSupportSandboxCollectionName(body, sessionId);
        }
        continue;
      }

      if (operator === "$facet" && body && typeof body === "object") {
        for (const facetPipeline of Object.values(body)) {
          if (Array.isArray(facetPipeline)) {
            rewriteSupportAggregationPipeline(facetPipeline, sessionId);
          }
        }
        continue;
      }

      if (
        (operator === "$lookup" ||
          operator === "$graphLookup" ||
          operator === "$unionWith") &&
        body &&
        typeof body === "object" &&
        !Array.isArray(body)
      ) {
        const lookup = body as Record<string, unknown>;
        if (
          typeof lookup.from === "string" &&
          supportSandboxCollectionNames.has(lookup.from)
        ) {
          lookup.from = getSupportSandboxCollectionName(
            lookup.from,
            sessionId,
          );
        }
        if (Array.isArray(lookup.pipeline)) {
          rewriteSupportAggregationPipeline(lookup.pipeline, sessionId);
        }
      }
    }
  }
};

export const applyTenantScope = (
  schema: Schema<any, any, any, any, any, any, any>,
  options: TenantScopeOptions = {},
) => {
  schema.add({
    companyId: {
      type: Schema.Types.ObjectId,
      ref: "Company",
      index: true,
    },
  });
  registerSupportSandboxSchema(schema);

  const societyField = options.disableSocietyScope
    ? undefined
    : options.societyIdField ??
      (schema.path("societyId") ? "societyId" : undefined);
  const societyIdsField = options.disableSocietyScope
    ? undefined
    : options.societyIdsField;
  const societyFields = [societyField, societyIdsField].filter(
    (field): field is string => Boolean(field),
  );
  const hasSocietyAccess = (context?: TenantContext) =>
    Boolean(context && !context.isSuperAdmin && context.societyIds);
  const assertSocietyAccess = (
    field: string,
    value: unknown,
    context: TenantContext,
  ) => {
    const assigned = context.societyIds ?? [];
    const values = field === societyIdsField
      ? Array.isArray(value) ? value : []
      : [value];
    if (
      field === societyIdsField &&
      options.includeUnassignedSocietyIds &&
      values.length === 0
    ) {
      return;
    }
    if (
      values.length === 0 ||
      values.some(
        (id) => !assigned.some((assignedId) => String(assignedId) === String(id)),
      )
    ) {
      throw new Error("Cannot access or assign a society outside your scope.");
    }
  };
  const assertSocietyUpdate = (update: unknown, context: TenantContext) => {
    if (!societyFields.length || !update) return;
    if (Array.isArray(update)) {
      throw new Error("Pipeline updates are not supported for society-scoped records.");
    }
    if (typeof update !== "object") return;
    const updateDocument = update as Record<string, unknown>;
    for (const [operator, operation] of Object.entries(updateDocument)) {
      if (operator.startsWith("$")) {
        if (!operation || typeof operation !== "object") continue;
        for (const [field, value] of Object.entries(
          operation as Record<string, unknown>,
        )) {
          if (societyFields.includes(field)) {
            assertSocietyAccess(field, value, context);
          }
          if (
            operator === "$rename" &&
            societyFields.includes(String(value))
          ) {
            throw new Error("Society assignments cannot be renamed.");
          }
        }
      } else if (societyFields.includes(operator)) {
        assertSocietyAccess(operator, operation, context);
      }
    }
  };

  const scopeQuery = (operation: string) =>
    function (this: Query<any, any>) {
      const context = currentTenantContext();
      if (!context || context.isSuperAdmin) return;

      const scopeFilters: Record<string, unknown>[] = [];
      if (context.companyId) {
        scopeFilters.push({ companyId: context.companyId });
      }
      if (context.supportMode && !context.supportSessionId) {
        throw new Error("Support session isolation context is missing.");
      }
      if (hasSocietyAccess(context)) {
        if (societyField) {
          scopeFilters.push({ [societyField]: { $in: context.societyIds } });
        }
        if (societyIdsField) {
          scopeFilters.push(
            options.includeUnassignedSocietyIds
              ? {
                  $or: [
                    { [societyIdsField]: { $in: context.societyIds } },
                    { [societyIdsField]: { $size: 0 } },
                    { [societyIdsField]: { $exists: false } },
                  ],
                }
              : { [societyIdsField]: { $in: context.societyIds } },
          );
        }
      }
      if (scopeFilters.length) {
        this.setQuery({ $and: [this.getFilter(), ...scopeFilters] });
      }

      if (
        operation === "updateOne" ||
        operation === "updateMany" ||
        operation === "findOneAndUpdate" ||
        operation === "findOneAndReplace" ||
        operation === "replaceOne"
      ) {
        const update = this.getUpdate();
        if (hasSocietyAccess(context)) {
          assertSocietyUpdate(update, context);
        }
        if (Array.isArray(update)) {
          if (context.companyId) {
            this.setUpdate([
              ...update,
              { $set: { companyId: context.companyId } },
            ]);
          }
          return;
        }

        if (update) {
          const updateDocument = update as Record<string, unknown>;
          if (
            operation === "replaceOne" ||
            operation === "findOneAndReplace"
          ) {
            this.setUpdate(
              context.companyId
                ? { ...updateDocument, companyId: context.companyId }
                : updateDocument as never,
            );
            return;
          }
          const set = (
            updateDocument.$set &&
            typeof updateDocument.$set === "object"
              ? updateDocument.$set
              : {}
          ) as Record<string, unknown>;
          const setOnInsert = (
            updateDocument.$setOnInsert &&
            typeof updateDocument.$setOnInsert === "object"
              ? updateDocument.$setOnInsert
              : {}
          ) as Record<string, unknown>;

          if (context.companyId) delete updateDocument.companyId;
          delete set.companyId;
          delete setOnInsert.companyId;
          for (const [operator, operatorValue] of Object.entries(updateDocument)) {
            if (
              typeof operatorValue !== "object" ||
              operatorValue === null ||
              Array.isArray(operatorValue)
            ) {
              continue;
            }
            const fields = operatorValue as Record<string, unknown>;
            for (const [field, value] of Object.entries(fields)) {
              if (
                field === "companyId" ||
                (operator === "$rename" && value === "companyId")
              ) {
                delete fields[field];
              }
            }
          }
          updateDocument.$set = set;
          updateDocument.$setOnInsert = setOnInsert;
          this.setUpdate(updateDocument as never);
          if (context.companyId) this.set("companyId", context.companyId);
        }
      }
    };

  schema.pre("countDocuments", scopeQuery("countDocuments"));
  schema.pre("distinct", scopeQuery("distinct"));
  schema.pre("deleteMany", scopeQuery("deleteMany"));
  schema.pre("deleteOne", scopeQuery("deleteOne"));
  schema.pre("find", scopeQuery("find"));
  schema.pre("findOne", scopeQuery("findOne"));
  schema.pre("findOneAndDelete", scopeQuery("findOneAndDelete"));
  schema.pre("findOneAndReplace", scopeQuery("findOneAndReplace"));
  schema.pre("findOneAndUpdate", scopeQuery("findOneAndUpdate"));
  schema.pre("replaceOne", scopeQuery("replaceOne"));
  schema.pre("updateMany", scopeQuery("updateMany"));
  schema.pre("updateOne", scopeQuery("updateOne"));

  schema.pre(
    "insertMany",
    function (
      next: (error?: Error | null) => void,
      documents: Array<Record<string, unknown>>,
    ) {
      const context = currentTenantContext();
      if (!context?.companyId || context.isSuperAdmin) {
        if (!hasSocietyAccess(context)) {
          next();
          return;
        }
      }
      for (const document of documents) {
        if (context?.companyId && (
          document.companyId &&
          String(document.companyId) !== String(context.companyId)
        )) {
          next(new Error("Cannot insert a record for another company."));
          return;
        }
        if (context?.companyId) document.companyId = context.companyId;
        if (context && hasSocietyAccess(context)) {
          for (const field of societyFields) {
            if (document[field] !== undefined) {
              if (field === "_id" && options.societyIdField === "_id") {
                continue;
              }
              try {
                assertSocietyAccess(field, document[field], context);
              } catch (error) {
                next(error as Error);
                return;
              }
            }
          }
        }
      }
      next();
    },
  );

  schema.pre("aggregate", function () {
    const context = currentTenantContext();
    if (!context || context.isSuperAdmin) return;
    const match: Record<string, unknown> = {};
    if (context.companyId) match.companyId = context.companyId;
    if (hasSocietyAccess(context)) {
      if (societyField) match[societyField] = { $in: context.societyIds };
      if (societyIdsField) {
        match[societyIdsField] = { $in: context.societyIds };
      }
    }
    if (Object.keys(match).length) this.pipeline().unshift({ $match: match });
    if (context.supportMode) {
      if (!context.supportSessionId) {
        throw new Error("Support session isolation context is missing.");
      }
      rewriteSupportAggregationPipeline(this.pipeline(), context.supportSessionId);
    }
  });

  schema.pre("save", function (this: Document) {
    const context = currentTenantContext();
    if (!context || context.isSuperAdmin) return;
    if (context.companyId) {
      const recordCompanyId = this.get("companyId");
      if (
        recordCompanyId &&
        String(recordCompanyId) !== String(context.companyId)
      ) {
        throw new Error("Cannot move a record to another company.");
      }
      this.set("companyId", context.companyId);
    }
    if (hasSocietyAccess(context)) {
      for (const field of societyFields) {
        const value = this.get(field);
        if (value !== undefined && value !== null) {
          if (field === societyIdsField && !this.isNew) continue;
          if (field === "_id" && options.societyIdField === "_id" && this.isNew) {
            continue;
          }
          assertSocietyAccess(field, value, context);
        }
      }
    }
  });
};
