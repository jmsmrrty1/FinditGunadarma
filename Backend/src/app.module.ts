import { Module } from '@nestjs/common';
import pg from 'pg';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CategoriesModule } from './categories/categories.module.js';
import { ReportsModule } from './reports/reports.module.js';
import { LocationsModule } from './locations/locations.module.js';
import { PrivateContactsModule } from './private-contacts/private-contacts.module.js';
import { ClaimsModule } from './claims/claims.module.js';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { ThrottlerGuard, ThrottlerModule } from './common/throttler.js';
import { APP_GUARD } from '@nestjs/core';
import { AuthModule } from './auth/auth.module.js';
import { UploadsModule } from './uploads/uploads.module.js';
import { AdminModule } from './admin/admin.module.js';

export const ObserveInstrument = undefined;

@Module({
  imports: [
    ConfigModule.forRoot({isGlobal: true}),
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 60 }]),
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const rawDatabaseUrl = config.get<string>('DATABASE_URL');
        let databaseUrl = rawDatabaseUrl;
        if (
          rawDatabaseUrl &&
          config.get<string>('DB_POOL_MODE') !== 'session'
        ) {
          try {
            const parsed = new URL(rawDatabaseUrl);
            if (
              parsed.hostname.endsWith('.pooler.supabase.com') &&
              (parsed.port === '' || parsed.port === '5432')
            ) {
              // Gunakan Supavisor Transaction Mode (6543) untuk serverless agar tidak menghabiskan batas 15 slot Session Mode (5432)
              parsed.port = '6543';
              databaseUrl = parsed.toString();
            }
          } catch {
            // Biarkan apa adanya bila format URL khusus
          }
        }
        const host = config.get<string>('DB_HOST', '127.0.0.1');
        const useSsl =
          config.get<string>('DB_SSL') === 'true' ||
          (Boolean(databaseUrl) && !databaseUrl?.includes('localhost')) ||
          (host !== '127.0.0.1' && host !== 'localhost');

        return {
          type: 'postgres' as const,
          ...(databaseUrl
            ? { url: databaseUrl }
            : {
                host,
                port: Number(config.get<string>('DB_PORT', '5432')),
                username: config.get<string>('DB_USER', 'postgres'),
                password: config.get<string>('DB_PASS', ''),
                database: config.get<string>('DB_NAME', 'postgres'),
              }),
          ...(useSsl ? { ssl: { rejectUnauthorized: false } } : {}),
          driver: pg,
          retryAttempts: 2,
          retryDelay: 1000,
          connectTimeoutMS: 8000,
          extra: {
            max: 1,
            min: 0,
            idleTimeoutMillis: 3000,
            connectionTimeoutMillis: 8000,
            statement_timeout: 8000,
            query_timeout: 8000,
            allowExitOnIdle: true,
          },
          autoLoadEntities: true,
          synchronize: false,
        };
      },
    }),
    ReportsModule,
    CategoriesModule,
    LocationsModule,
    PrivateContactsModule,
    ClaimsModule,
    AuthModule,
    UploadsModule,
    AdminModule,
  ],
  controllers: [AppController],
  providers: [{ provide: APP_GUARD,  useClass: ThrottlerGuard },AppService],
})
export class AppModule {}
