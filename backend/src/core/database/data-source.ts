import 'reflect-metadata';
import { config as loadEnv } from 'dotenv';
import { DataSource } from 'typeorm';
import { buildConfig } from '../config/configuration';
import { MIGRATIONS } from './migrations';

/*
 * Connection used only by the TypeORM CLI (`npm run migration:*`).
 * The application itself connects through TypeOrmModule in AppModule.
 * Reads the same validated configuration, so a bad .env fails here too.
 */
loadEnv({ quiet: true });
const { database: db } = buildConfig(process.env);

export default new DataSource({
  type: 'mysql',
  host: db.host,
  port: db.port,
  username: db.username,
  password: db.password,
  database: db.database,
  charset: 'utf8mb4',
  migrations: MIGRATIONS,
  migrationsTransactionMode: 'each',
  logging: db.logging,
});
