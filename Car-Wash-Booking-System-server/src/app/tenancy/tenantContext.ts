import { AsyncLocalStorage } from "node:async_hooks";
import { Document, Query, Schema, Types } from "mongoose";

type TenantContext = {
  companyId?: Types.ObjectId;
  isSuperAdmin?: boolean;
  supportMode?: boolean;
};

const tenantContext = new AsyncLocalStorage<TenantContext>();

export const runWithTenantContext = <T>(
  context: TenantContext,
  callback: () => T,
) => tenantContext.run(context, callback);

export const currentTenantContext = () => tenantContext.getStore();

export const applyTenantScope = (
  schema: Schema<any, any, any, any, any, any, any>,
) => {
  schema.add({
    companyId: {
      type: Schema.Types.ObjectId,
      ref: "Company",
      index: true,
    },
  });

  const scopeQuery = (operation: string) =>
    function (this: Query<any, any>) {
      const context = currentTenantContext();
      if (!context?.companyId || context.isSuperAdmin) return;

      this.setQuery({
        $and: [this.getFilter(), { companyId: context.companyId }],
      });

      if (
        operation === "updateOne" ||
        operation === "updateMany" ||
        operation === "findOneAndUpdate" ||
        operation === "findOneAndReplace" ||
        operation === "replaceOne"
      ) {
        const update = this.getUpdate();
        if (Array.isArray(update)) {
          this.setUpdate([
            ...update,
            { $set: { companyId: context.companyId } },
          ]);
          return;
        }

        if (update) {
          const updateDocument = update as Record<string, unknown>;
          if (
            operation === "replaceOne" ||
            operation === "findOneAndReplace"
          ) {
            this.setUpdate({
              ...updateDocument,
              companyId: context.companyId,
            } as never);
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

          delete updateDocument.companyId;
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
          this.set("companyId", context.companyId);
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
        next();
        return;
      }
      for (const document of documents) {
        if (
          document.companyId &&
          String(document.companyId) !== String(context.companyId)
        ) {
          next(new Error("Cannot insert a record for another company."));
          return;
        }
        document.companyId = context.companyId;
      }
      next();
    },
  );

  schema.pre("aggregate", function () {
    const context = currentTenantContext();
    if (!context?.companyId || context.isSuperAdmin) return;
    this.pipeline().unshift({ $match: { companyId: context.companyId } });
  });

  schema.pre("save", function (this: Document) {
    const context = currentTenantContext();
    if (!context?.companyId || context.isSuperAdmin) return;
    const recordCompanyId = this.get("companyId");
    if (
      recordCompanyId &&
      String(recordCompanyId) !== String(context.companyId)
    ) {
      throw new Error("Cannot move a record to another company.");
    }
    this.set("companyId", context.companyId);
  });
};
