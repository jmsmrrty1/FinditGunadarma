import { MigrationInterface, QueryRunner } from 'typeorm';

export class LifecycleAndIndexes1766560000000 implements MigrationInterface {
  name = 'LifecycleAndIndexes1766560000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TYPE "public"."reports_status_enum" ADD VALUE IF NOT EXISTS 'handed_over'`,
    );
    await queryRunner.query(
      `ALTER TYPE "public"."reports_status_enum" ADD VALUE IF NOT EXISTS 'archived'`,
    );
    await queryRunner.query(
      `ALTER TYPE "public"."claims_status_enum" ADD VALUE IF NOT EXISTS 'handed_over'`,
    );

    await queryRunner.query(`
      ALTER TABLE "public"."reports"
        ADD COLUMN IF NOT EXISTS "handed_over_at" timestamptz NULL DEFAULT NULL,
        ADD COLUMN IF NOT EXISTS "archived_at" timestamptz NULL DEFAULT NULL,
        ADD COLUMN IF NOT EXISTS "archive_reason" varchar(100) NULL DEFAULT NULL
    `);

    await queryRunner.query(`
      ALTER TABLE "public"."claims"
        ADD COLUMN IF NOT EXISTS "proof_photo_path" varchar(255) NULL DEFAULT NULL,
        ADD COLUMN IF NOT EXISTS "handover_code_hash" varchar(255) NULL DEFAULT NULL,
        ADD COLUMN IF NOT EXISTS "rejection_reason" varchar(240) NULL DEFAULT NULL,
        ADD COLUMN IF NOT EXISTS "handed_over_at" timestamptz NULL DEFAULT NULL
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "public"."claim_proofs" (
        "filename" varchar(64) NOT NULL,
        "mime" varchar(50) NOT NULL,
        "data" bytea NOT NULL,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "PK_claim_proofs_filename" PRIMARY KEY ("filename")
      )
    `);
    await queryRunner.query(
      `ALTER TABLE "public"."claim_proofs" ENABLE ROW LEVEL SECURITY`,
    );

    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_claims_report_id" ON "public"."claims" ("report_id")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_private_contact_report_id" ON "public"."private_contact" ("report_id")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_reports_category_id" ON "public"."reports" ("category_id")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_reports_location_id" ON "public"."reports" ("location_id")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "public"."IDX_reports_location_id"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "public"."IDX_reports_category_id"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "public"."IDX_private_contact_report_id"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "public"."IDX_claims_report_id"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "public"."claim_proofs"`);
    await queryRunner.query(`
      ALTER TABLE "public"."claims"
        DROP COLUMN IF EXISTS "handed_over_at",
        DROP COLUMN IF EXISTS "rejection_reason",
        DROP COLUMN IF EXISTS "handover_code_hash",
        DROP COLUMN IF EXISTS "proof_photo_path"
    `);
    await queryRunner.query(`
      ALTER TABLE "public"."reports"
        DROP COLUMN IF EXISTS "archive_reason",
        DROP COLUMN IF EXISTS "archived_at",
        DROP COLUMN IF EXISTS "handed_over_at"
    `);
  }
}
