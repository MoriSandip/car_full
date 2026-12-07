import dns from 'node:dns';

dns.setServers(['8.8.8.8', '1.1.1.1']);

import mongoose from 'mongoose';
import app from './app';
import config from './app/config';
import { CompanyService } from './modules/Company/company.service';
import { CompanySaasService } from './modules/Company/companySaas.service';
import { supportsMongoTransactions } from './app/utils/mongoTransactionSupport';
import { BookingService } from './modules/Booking/booking.service';

async function main() {
  try {
    console.log('Starting CarWash server...');

    // Step 1: Validate JWT secrets
    console.log('Checking JWT configuration...');

    const jwtSecrets = [config.jwt_access_secret, config.jwt_refresh_secret];

    if (
      jwtSecrets.some(
        (secret) =>
          !secret ||
          secret.length < 32 ||
          /^(change.?me|secret|password|your.?secret)$/i.test(secret),
      ) ||
      jwtSecrets[0] === jwtSecrets[1]
    ) {
      throw new Error(
        'JWT secrets must be distinct and at least 32 characters.',
      );
    }

    console.log('JWT configuration OK');

    // Step 2: Validate database URL
    console.log('Checking database configuration...');

    if (!config.database_url) {
      throw new Error('DATABASE_URL is not configured.');
    }

    console.log('Database URL found');

    // Step 3: Connect MongoDB
    console.log('Connecting to MongoDB...');

    await mongoose.connect(config.database_url as string);

    console.log('MongoDB connected successfully');
    const database = mongoose.connection.db;
    if (!database) {
      throw new Error('MongoDB connection did not expose a database handle.');
    }
    const mongoHello = await database.admin().command({ hello: 1 });
    if (!supportsMongoTransactions(mongoHello)) {
      console.error(
        'MongoDB transaction support is required; configure DATABASE_URL for a replica set or sharded cluster.',
      );
      throw new Error('MongoDB transaction support is unavailable.');
    }
    console.log('MongoDB transaction support confirmed');
    await CompanyService.ensureDefaultCompanyAndMigrateLegacyData();
    await CompanySaasService.cleanupSupportSandboxes();
    const assignmentRecovery = setInterval(() => {
      void Promise.all([
        BookingService.reassignExpiredWorkerAssignments(),
        BookingService.reassignNoShowWorkerAssignments(),
      ]).catch((error: unknown) => {
        console.error(
          'Worker assignment recovery failed.',
          error instanceof Error ? error.message : 'Unknown recovery error.',
        );
      });
    }, 60_000);
    assignmentRecovery.unref();
    const supportSandboxCleanup = setInterval(() => {
      void CompanySaasService.cleanupSupportSandboxes().catch(
        (error: unknown) => {
          console.error(
            'Expired support sandbox cleanup failed.',
            error instanceof Error ? error.message : 'Unknown cleanup error.',
          );
        },
      );
    }, 60_000);
    supportSandboxCleanup.unref();

    // Step 4: Start server
    app.listen(config.port, () => {
      console.log(`Server listening on port ${config.port}`);
    });
  } catch (error: unknown) {
    if (error instanceof Error) {
      console.error(`Server startup failed (${error.name}).`);
    } else {
      console.error('Server startup failed with an unknown error.');
    }

    process.exitCode = 1;
  }
}

main();
