import { MigrationInterface, QueryRunner } from 'typeorm';

export class InitialSchema1732620000000 implements MigrationInterface {
  name = 'InitialSchema1732620000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TYPE "public"."admins_role_enum" AS ENUM('super_admin', 'admin')
    `);
    await queryRunner.query(`
      CREATE TYPE "public"."reports_status_enum" AS ENUM('pending', 'lost', 'found')
    `);
    await queryRunner.query(`
      CREATE TYPE "public"."claims_status_enum" AS ENUM('pending', 'approved', 'rejected')
    `);

    await queryRunner.query(`
      CREATE TABLE "admins" (
        "id" SERIAL NOT NULL,
        "username_or_email" varchar(100) NOT NULL,
        "auth_reference" varchar(255) NOT NULL,
        "role" "public"."admins_role_enum" NOT NULL DEFAULT 'admin',
        "is_active" boolean NOT NULL DEFAULT true,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "PK_admins_id" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_admins_username_or_email" UNIQUE ("username_or_email")
      )
    `);

    await queryRunner.query(`
      CREATE TABLE "revoked_tokens" (
        "jti" varchar(36) NOT NULL,
        "expires_at" timestamptz NOT NULL,
        CONSTRAINT "PK_revoked_tokens_jti" PRIMARY KEY ("jti")
      )
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_revoked_tokens_expires_at" ON "revoked_tokens" ("expires_at")
    `);

    await queryRunner.query(`
      CREATE TABLE "categories" (
        "id" SERIAL NOT NULL,
        "name" varchar(100) NOT NULL,
        CONSTRAINT "PK_categories_id" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_categories_name" UNIQUE ("name")
      )
    `);

    await queryRunner.query(`
      CREATE TABLE "locations" (
        "id" SERIAL NOT NULL,
        "campus" varchar(100) NOT NULL,
        "building" varchar(100) NOT NULL,
        "area_name" varchar(150) NOT NULL,
        CONSTRAINT "PK_locations_id" PRIMARY KEY ("id"),
        CONSTRAINT "uq_locations_campus_building_area" UNIQUE ("campus", "building", "area_name")
      )
    `);

    await queryRunner.query(`
      CREATE TABLE "reports" (
        "id" varchar(20) NOT NULL,
        "report_type" varchar(20) NOT NULL,
        "item_name" varchar(150) NOT NULL,
        "description_public" text NOT NULL,
        "event_date" date NOT NULL,
        "event_time_optional" varchar(50) NULL,
        "photo_url_optional" varchar(255) NULL,
        "status" "public"."reports_status_enum" NOT NULL DEFAULT 'pending',
        "manage_code_hash" varchar(255) NULL,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        "category_id" integer NULL,
        "location_id" integer NULL,
        CONSTRAINT "PK_reports_id" PRIMARY KEY ("id"),
        CONSTRAINT "FK_reports_category" FOREIGN KEY ("category_id") REFERENCES "categories"("id") ON DELETE RESTRICT ON UPDATE NO ACTION,
        CONSTRAINT "FK_reports_location" FOREIGN KEY ("location_id") REFERENCES "locations"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
      )
    `);
    await queryRunner.query(`CREATE INDEX "IDX_reports_report_type" ON "reports" ("report_type")`);
    await queryRunner.query(`CREATE INDEX "IDX_reports_item_name" ON "reports" ("item_name")`);
    await queryRunner.query(`CREATE INDEX "IDX_reports_event_date" ON "reports" ("event_date")`);
    await queryRunner.query(`CREATE INDEX "IDX_reports_status" ON "reports" ("status")`);
    await queryRunner.query(`CREATE INDEX "IDX_reports_created_at" ON "reports" ("created_at")`);

    await queryRunner.query(`
      CREATE TABLE "private_contact" (
        "id" SERIAL NOT NULL,
        "contact_name" varchar(100) NOT NULL,
        "contact_method" varchar(50) NOT NULL,
        "contact_value" varchar(150) NOT NULL,
        "report_id" varchar(20) NULL,
        CONSTRAINT "PK_private_contact_id" PRIMARY KEY ("id"),
        CONSTRAINT "FK_private_contact_report" FOREIGN KEY ("report_id") REFERENCES "reports"("id") ON DELETE CASCADE ON UPDATE NO ACTION
      )
    `);

    await queryRunner.query(`
      CREATE TABLE "claims" (
        "id" SERIAL NOT NULL,
        "claimant_name" varchar(120) NOT NULL,
        "student_number_optional" varchar(30) NULL,
        "contact_private" varchar(150) NOT NULL,
        "claim_details_private" text NOT NULL,
        "status" "public"."claims_status_enum" NOT NULL DEFAULT 'pending',
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "reviewed_at" timestamptz NULL DEFAULT NULL,
        "report_id" varchar(20) NULL,
        CONSTRAINT "PK_claims_id" PRIMARY KEY ("id"),
        CONSTRAINT "FK_claims_report" FOREIGN KEY ("report_id") REFERENCES "reports"("id") ON DELETE CASCADE ON UPDATE NO ACTION
      )
    `);
    await queryRunner.query(`CREATE INDEX "IDX_claims_status" ON "claims" ("status")`);
    await queryRunner.query(`CREATE INDEX "IDX_claims_created_at" ON "claims" ("created_at")`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "claims"`);
    await queryRunner.query(`DROP TABLE "private_contact"`);
    await queryRunner.query(`DROP TABLE "reports"`);
    await queryRunner.query(`DROP TABLE "locations"`);
    await queryRunner.query(`DROP TABLE "categories"`);
    await queryRunner.query(`DROP TABLE "revoked_tokens"`);
    await queryRunner.query(`DROP TABLE "admins"`);
    await queryRunner.query(`DROP TYPE "public"."claims_status_enum"`);
    await queryRunner.query(`DROP TYPE "public"."reports_status_enum"`);
    await queryRunner.query(`DROP TYPE "public"."admins_role_enum"`);
  }
}
