import assert from 'node:assert/strict';
import test from 'node:test';
import { Types } from 'mongoose';
import {
  getSupportSandboxCollectionName,
  registerSupportSandboxCollection,
  rewriteSupportAggregationPipeline,
} from './tenantContext';

test('rewrites nested support lookups to session collections only', () => {
  const sessionId = new Types.ObjectId();
  registerSupportSandboxCollection('bookings');
  registerSupportSandboxCollection('customers');
  const pipeline = [
    {
      $lookup: {
        from: 'customers',
        pipeline: [{ $graphLookup: { from: 'bookings' } }],
      },
    },
    { $unionWith: 'bookings' },
    { $facet: { external: [{ $lookup: { from: 'externalRecords' } }] } },
  ];

  rewriteSupportAggregationPipeline(pipeline, sessionId);

  assert.deepEqual(pipeline, [
    {
      $lookup: {
        from: getSupportSandboxCollectionName('customers', sessionId),
        pipeline: [
          {
            $graphLookup: {
              from: getSupportSandboxCollectionName('bookings', sessionId),
            },
          },
        ],
      },
    },
    { $unionWith: getSupportSandboxCollectionName('bookings', sessionId) },
    { $facet: { external: [{ $lookup: { from: 'externalRecords' } }] } },
  ]);
});
