-- FindIt Gunadarma - PostgreSQL Schema for Supabase
-- Jalankan SQL ini di Supabase Dashboard -> SQL Editor (project: findit)

-- Hapus tabel lama (dari prototipe sebelumnya) jika ada
DROP TABLE IF EXISTS "claims" CASCADE;
DROP TABLE IF EXISTS "private_contact" CASCADE;
DROP TABLE IF EXISTS "reports" CASCADE;
DROP TABLE IF EXISTS "locations" CASCADE;
DROP TABLE IF EXISTS "categories" CASCADE;
DROP TABLE IF EXISTS "revoked_tokens" CASCADE;
DROP TABLE IF EXISTS "admins" CASCADE;
DROP TABLE IF EXISTS "migrations" CASCADE;

DROP TYPE IF EXISTS "public"."claims_status_enum";
DROP TYPE IF EXISTS "public"."reports_status_enum";
DROP TYPE IF EXISTS "public"."admins_role_enum";

CREATE TYPE "public"."admins_role_enum" AS ENUM('super_admin', 'admin');
CREATE TYPE "public"."reports_status_enum" AS ENUM('pending', 'lost', 'found');
CREATE TYPE "public"."claims_status_enum" AS ENUM('pending', 'approved', 'rejected');

CREATE TABLE "admins" (
  "id" SERIAL NOT NULL,
  "username_or_email" varchar(100) NOT NULL,
  "auth_reference" varchar(255) NOT NULL,
  "role" "public"."admins_role_enum" NOT NULL DEFAULT 'admin',
  "is_active" boolean NOT NULL DEFAULT true,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT "PK_admins_id" PRIMARY KEY ("id"),
  CONSTRAINT "UQ_admins_username_or_email" UNIQUE ("username_or_email")
);

CREATE TABLE "revoked_tokens" (
  "jti" varchar(36) NOT NULL,
  "expires_at" timestamptz NOT NULL,
  CONSTRAINT "PK_revoked_tokens_jti" PRIMARY KEY ("jti")
);
CREATE INDEX "IDX_revoked_tokens_expires_at" ON "revoked_tokens" ("expires_at");

CREATE TABLE "categories" (
  "id" SERIAL NOT NULL,
  "name" varchar(100) NOT NULL,
  CONSTRAINT "PK_categories_id" PRIMARY KEY ("id"),
  CONSTRAINT "UQ_categories_name" UNIQUE ("name")
);

CREATE TABLE "locations" (
  "id" SERIAL NOT NULL,
  "campus" varchar(100) NOT NULL,
  "building" varchar(100) NOT NULL,
  "area_name" varchar(150) NOT NULL,
  CONSTRAINT "PK_locations_id" PRIMARY KEY ("id"),
  CONSTRAINT "uq_locations_campus_building_area" UNIQUE ("campus", "building", "area_name")
);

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
);
CREATE INDEX "IDX_reports_report_type" ON "reports" ("report_type");
CREATE INDEX "IDX_reports_item_name" ON "reports" ("item_name");
CREATE INDEX "IDX_reports_event_date" ON "reports" ("event_date");
CREATE INDEX "IDX_reports_status" ON "reports" ("status");
CREATE INDEX "IDX_reports_created_at" ON "reports" ("created_at");

CREATE TABLE "private_contact" (
  "id" SERIAL NOT NULL,
  "contact_name" varchar(100) NOT NULL,
  "contact_method" varchar(50) NOT NULL,
  "contact_value" varchar(150) NOT NULL,
  "report_id" varchar(20) NULL,
  CONSTRAINT "PK_private_contact_id" PRIMARY KEY ("id"),
  CONSTRAINT "FK_private_contact_report" FOREIGN KEY ("report_id") REFERENCES "reports"("id") ON DELETE CASCADE ON UPDATE NO ACTION
);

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
);
CREATE INDEX "IDX_claims_status" ON "claims" ("status");
CREATE INDEX "IDX_claims_created_at" ON "claims" ("created_at");

-- Catat migration TypeORM agar sinkron
CREATE TABLE "migrations" (
  "id" SERIAL NOT NULL,
  "timestamp" bigint NOT NULL,
  "name" varchar(255) NOT NULL,
  CONSTRAINT "PK_migrations_id" PRIMARY KEY ("id")
);
INSERT INTO "migrations" ("timestamp", "name")
VALUES (1732620000000, 'InitialSchema1732620000000');

-- Seed super_admin awal dari dump SQL
INSERT INTO "admins" ("username_or_email", "auth_reference", "role", "is_active")
VALUES (
  'admin_findit',
  'scrypt$32768$8$3$5d3982f50b7e2a2d6a9ab76440df51e5$db45fac9172bb9baf77bb824354b7d24d10451310ad7b9a9c33613ae9981eac7c3f891b1b08ef791698de54c08e64f39f96e2345156957219e4e4106072ec370',
  'super_admin',
  true
)
ON CONFLICT ("username_or_email") DO NOTHING;

-- Seed kategori & lokasi awal kampus Gunadarma
INSERT INTO "categories" ("name") VALUES
  ('Kartu identitas'),
  ('Dompet'),
  ('Handphone'),
  ('Elektronik'),
  ('Aksesori'),
  ('Tas'),
  ('Alat tulis'),
  ('Buku & dokumen'),
  ('Kunci'),
  ('Botol minum'),
  ('Lainnya')
ON CONFLICT ("name") DO NOTHING;

INSERT INTO "locations" ("campus", "building", "area_name") VALUES
  ('Kampus D', 'Gedung 1', 'Area Umum'),
  ('Kampus D', 'Gedung 2', 'Area Umum'),
  ('Kampus D', 'Gedung 3', 'Area Umum'),
  ('Kampus D', 'Gedung 4', 'Area Umum'),
  ('Kampus D', 'Gedung 5', 'Area Umum'),
  ('Kampus D', 'Gedung 6', 'Area Umum'),
  ('Kampus D', 'Gedung 7', 'Area Umum'),
  ('Kampus D', 'Gedung 8', 'Area Umum'),
  ('Kampus D', 'Masjid', 'Area Masjid'),
  ('Kampus D', 'Parkir', 'Area Parkir'),
  ('Kampus D', 'Lainnya', 'Area Lainnya'),
  ('Kampus E', 'Gedung 1', 'Area Umum'),
  ('Kampus E', 'Gedung 2', 'Area Umum'),
  ('Kampus E', 'Gedung 3', 'Area Umum'),
  ('Kampus E', 'Gedung 4', 'Area Umum'),
  ('Kampus E', 'Gedung 5', 'Area Umum'),
  ('Kampus E', 'Ilong', 'Area Ilong'),
  ('Kampus E', 'Masjid', 'Area Masjid'),
  ('Kampus E', 'Parkir', 'Area Parkir'),
  ('Kampus E', 'Lainnya', 'Area Lainnya'),
  ('Kampus G', 'Gedung 1', 'Area Umum'),
  ('Kampus G', 'Gedung 2', 'Area Umum'),
  ('Kampus G', 'Gedung 3', 'Area Umum'),
  ('Kampus G', 'Gedung 4', 'Area Umum'),
  ('Kampus G', 'Parkir', 'Area Parkir'),
  ('Kampus G', 'Musholla', 'Area Musholla'),
  ('Kampus G', 'Lainnya', 'Area Lainnya')
ON CONFLICT ("campus", "building", "area_name") DO NOTHING;

-- Aktifkan RLS agar Data API publik Supabase tidak bisa akses langsung (akses lewat NestJS Backend)
ALTER TABLE "admins" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "revoked_tokens" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "categories" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "locations" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "reports" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "private_contact" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "claims" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "migrations" ENABLE ROW LEVEL SECURITY;
