import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { Admins } from '../entities/admin.entity.js';
import { Categories } from '../entities/categories.entity.js';
import { ClaimProof } from '../entities/claim-proof.entity.js';
import { Claims } from '../entities/claims.entity.js';
import { Locations } from '../entities/locations.entity.js';
import { PrivateContact } from '../entities/privateContact.entity.js';
import { ReportPhoto } from '../entities/report-photo.entity.js';
import { Reports } from '../entities/reports.entity.js';
import { RevokedToken } from '../auth/revoked-token.entity.js';

try {
  process.loadEnvFile?.('.env');
} catch {
  // .env opsional jika environment variable sudah diset dari shell
}

const databaseUrl = process.env.DATABASE_URL;
const host = process.env.DB_HOST ?? '127.0.0.1';
const useSsl =
  process.env.DB_SSL === 'true' ||
  (Boolean(databaseUrl) && !databaseUrl?.includes('localhost')) ||
  (host !== '127.0.0.1' && host !== 'localhost');

export const AppDataSource = new DataSource({
  type: 'postgres',
  ...(databaseUrl
    ? { url: databaseUrl }
    : {
        host,
        port: Number(process.env.DB_PORT ?? '5432'),
        username: process.env.DB_USER ?? 'postgres',
        password: process.env.DB_PASS ?? '',
        database: process.env.DB_NAME ?? 'postgres',
      }),
  ...(useSsl ? { ssl: { rejectUnauthorized: false } } : {}),
  entities: [
    Admins,
    RevokedToken,
    Categories,
    Locations,
    Reports,
    ReportPhoto,
    ClaimProof,
    PrivateContact,
    Claims,
  ],
  migrations: ['dist/database/migrations/*.js'],
  synchronize: false,
});
