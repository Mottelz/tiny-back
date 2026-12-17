import { ConfigService } from '@nestjs/config';
import type { DataSourceOptions } from 'typeorm';
import { Environment } from '../config/env.validation.js';

// Used by the app (app.module.ts) and by the TypeORM command line (data-source.ts).
export function databaseOptions(config: ConfigService): DataSourceOptions {
  const isTest = config.get<Environment>('NODE_ENV') === Environment.Test;
  return {
    type: 'postgres',
    host: config.get<string>('DB_HOST'),
    port: config.get<number>('DB_PORT'),
    username: config.get<string>('DB_USER'),
    password: config.get<string>('DB_PASS'),
    database: config.get<string>('DB_NAME'),
    ssl: config.get<string>('DB_SSL') === 'true',
    // The compiled files, in dist/database/migrations.
    migrations: [`${import.meta.dirname}/migrations/*.js`],
    migrationsRun: !isTest, // run the new ones when the app starts
    synchronize: isTest, // only the e2e tests still build tables from the entities
  };
}
