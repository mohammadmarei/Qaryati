import type { TypeOrmModuleOptions } from '@nestjs/typeorm';
import type { DatabaseSettings } from '../config/configuration';

type EntityList = NonNullable<TypeOrmModuleOptions['entities']>;

/**
 * TypeORM connection options built from typed configuration.
 *
 * `autoLoadEntities` picks up every entity a feature module registers with
 * `TypeOrmModule.forFeature(...)`. `extraEntities` covers entities that are
 * not yet inside a feature module; it can be removed once every table is
 * owned by a module (architecture document, section 10).
 */
export function buildTypeOrmOptions(db: DatabaseSettings, extraEntities: EntityList = []): TypeOrmModuleOptions {
  return {
    type: 'mysql',
    host: db.host,
    port: db.port,
    username: db.username,
    password: db.password,
    database: db.database,
    charset: 'utf8mb4',
    entities: extraEntities,
    autoLoadEntities: true,
    // Schema changes go through migrations only (ADR-0003).
    synchronize: false,
    logging: db.logging,
  };
}
