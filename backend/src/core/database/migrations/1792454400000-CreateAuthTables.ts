import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Accounts and roles (owned by the users module), plus the four roles of the
 * permission policy (ADR-0004). Columns match the entities in
 * src/modules/users/entities exactly.
 */
export class CreateAuthTables1792454400000 implements MigrationInterface {
  name = 'CreateAuthTables1792454400000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE \`roles\` (
        \`id\` int unsigned NOT NULL AUTO_INCREMENT,
        \`name\` varchar(100) NOT NULL,
        \`description\` text NULL,
        PRIMARY KEY (\`id\`),
        UNIQUE INDEX \`uq_roles_name\` (\`name\`)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);

    await queryRunner.query(`
      CREATE TABLE \`users\` (
        \`id\` int unsigned NOT NULL AUTO_INCREMENT,
        \`email\` varchar(255) NOT NULL,
        \`full_name\` varchar(255) NOT NULL,
        \`password_hash\` varchar(255) NOT NULL,
        \`is_enabled\` tinyint NOT NULL DEFAULT 1,
        \`created_at\` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
        \`updated_at\` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        PRIMARY KEY (\`id\`),
        UNIQUE INDEX \`uq_users_email\` (\`email\`)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);

    await queryRunner.query(`
      CREATE TABLE \`user_roles\` (
        \`users_id\` int unsigned NOT NULL,
        \`roles_id\` int unsigned NOT NULL,
        PRIMARY KEY (\`users_id\`, \`roles_id\`),
        INDEX \`fk_user_roles_role\` (\`roles_id\`),
        CONSTRAINT \`fk_user_roles_user\` FOREIGN KEY (\`users_id\`) REFERENCES \`users\` (\`id\`) ON DELETE CASCADE,
        CONSTRAINT \`fk_user_roles_role\` FOREIGN KEY (\`roles_id\`) REFERENCES \`roles\` (\`id\`) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);

    await queryRunner.query(
      `INSERT INTO \`roles\` (\`name\`, \`description\`) VALUES
        ('admin', 'Manages users and roles; may perform every action'),
        ('editor', 'Curates and updates village content'),
        ('reviewer', 'Verifies submitted content against its sources'),
        ('contributor', 'Submits new village content for review')`,
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE `user_roles`');
    await queryRunner.query('DROP TABLE `users`');
    await queryRunner.query('DROP TABLE `roles`');
  }
}
