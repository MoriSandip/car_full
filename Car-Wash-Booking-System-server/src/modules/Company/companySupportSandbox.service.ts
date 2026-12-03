import mongoose, { Model, Types } from 'mongoose';
import {
  currentTenantContext,
  getSupportSandboxSchemaOptions,
  getSupportSandboxCollectionName,
  registerSupportSandboxCollection,
} from '../../app/tenancy/tenantContext';

const SUPPORT_ROUTED_COLLECTION_METHODS = [
  'aggregate',
  'bulkWrite',
  'countDocuments',
  'deleteMany',
  'deleteOne',
  'distinct',
  'estimatedDocumentCount',
  'find',
  'findOne',
  'findOneAndDelete',
  'findOneAndReplace',
  'findOneAndUpdate',
  'insertMany',
  'insertOne',
  'replaceOne',
  'updateMany',
  'updateOne',
] as const;

const routedCollections = new WeakSet<object>();

export const normalizeSupportSandboxIndexOptions = <
  T extends { unique?: unknown },
>(
  options: T,
) => {
  const { unique, ...indexOptions } = options;
  const normalizedUnique = Array.isArray(unique) ? unique[0] : unique;
  return typeof normalizedUnique === "boolean"
    ? { ...indexOptions, unique: normalizedUnique }
    : indexOptions;
};

const supportScopedModels = (): Model<unknown>[] =>
  mongoose
    .modelNames()
    .map((name) => mongoose.model(name) as Model<unknown>)
    .filter(
      (model) => getSupportSandboxSchemaOptions(model.schema) !== undefined,
    );

const installSupportCollectionRouting = (model: Model<unknown>) => {
  const collection = model.collection;
  if (routedCollections.has(collection)) return;
  routedCollections.add(collection);

  for (const methodName of SUPPORT_ROUTED_COLLECTION_METHODS) {
    const originalMethod = Reflect.get(collection, methodName);
    if (typeof originalMethod !== 'function') continue;
    Reflect.set(collection, methodName, (...args: unknown[]) => {
      const context = currentTenantContext();
      if (!context?.supportMode) {
        return Reflect.apply(originalMethod, collection, args);
      }
      if (!context.supportSessionId) {
        throw new Error('Support session isolation context is missing.');
      }

      const target = model.db.collection(
        getSupportSandboxCollectionName(
          collection.collectionName,
          context.supportSessionId,
        ),
      );
      const targetMethod = Reflect.get(target, methodName);
      if (typeof targetMethod !== 'function') {
        throw new Error(`Support sandbox does not support ${methodName}.`);
      }
      return Reflect.apply(targetMethod, target, args);
    });
  }
};

const createSupportCollectionSnapshot = async (
  model: Model<unknown>,
  companyId: Types.ObjectId,
  sessionId: Types.ObjectId,
) => {
  const collectionName = getSupportSandboxCollectionName(
    model.collection.collectionName,
    sessionId,
  );
  const database = model.db.db;
  if (!database) {
    throw new Error('MongoDB connection is not ready.');
  }
  const sourceCollection = database.collection(model.collection.collectionName);

  await model.db.createCollection(collectionName);
  const destination = model.db.collection(collectionName);
  for (const [keys, options] of model.schema.indexes()) {
    await destination.createIndex(
      keys as Parameters<typeof destination.createIndex>[0],
      normalizeSupportSandboxIndexOptions(options),
    );
  }

  const snapshotFilter = getSupportSandboxSchemaOptions(model.schema)
    ?.includeGlobal
    ? { $or: [{ companyId }, { companyId: { $exists: false } }] }
    : { companyId };
  const cursor = sourceCollection.find(snapshotFilter);
  let batch: Record<string, unknown>[] = [];
  for await (const document of cursor) {
    batch.push(document as Record<string, unknown>);
    if (batch.length === 500) {
      await destination.insertMany(batch, { ordered: true });
      batch = [];
    }
  }
  if (batch.length) {
    await destination.insertMany(batch, { ordered: true });
  }
};

export const createCompanySupportSandbox = async (
  companyId: Types.ObjectId,
  sessionId: Types.ObjectId,
) => {
  const models = supportScopedModels();
  const collectionNames: string[] = [];
  try {
    for (const model of models) {
      registerSupportSandboxCollection(model.collection.collectionName);
    }
    for (const model of models) {
      collectionNames.push(
        getSupportSandboxCollectionName(
          model.collection.collectionName,
          sessionId,
        ),
      );
      await createSupportCollectionSnapshot(model, companyId, sessionId);
      installSupportCollectionRouting(model);
    }
  } catch (error) {
    for (const collectionName of collectionNames) {
      try {
        await mongoose.connection.dropCollection(collectionName);
      } catch (cleanupError) {
        if (
          typeof cleanupError !== 'object' ||
          cleanupError === null ||
          !('code' in cleanupError) ||
          cleanupError.code !== 26
        ) {
          throw cleanupError;
        }
      }
    }
    throw error;
  }
};

export const dropCompanySupportSandbox = async (
  sessionId: Types.ObjectId | string,
) => {
  const dropResults = await Promise.all(
    supportScopedModels().map(async (model) => {
      const collectionName = getSupportSandboxCollectionName(
        model.collection.collectionName,
        sessionId,
      );
      try {
        await model.db.dropCollection(collectionName);
      } catch (error) {
        if (
          typeof error === 'object' &&
          error !== null &&
          'code' in error &&
          error.code === 26
        ) {
          return;
        }
        throw error;
      }
    }),
  );
  return dropResults.length;
};

export const dropOrphanedCompanySupportSandboxes = async (
  activeSessionIds: string[],
) => {
  const database = mongoose.connection.db;
  if (!database) throw new Error('MongoDB connection is not ready.');
  const active = new Set(activeSessionIds);
  const collections = await database
    .listCollections({ name: /^support_[a-f\d]{24}_/i }, { nameOnly: true })
    .toArray();
  const orphaned = collections.filter((collection) => {
    const sessionId = collection.name.split('_')[1];
    return sessionId && !active.has(sessionId);
  });
  for (const collection of orphaned) {
    await database.dropCollection(collection.name);
  }
  return orphaned.length;
};
