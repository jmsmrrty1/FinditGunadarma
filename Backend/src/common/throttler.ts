import {
  CanActivate,
  ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
  Module,
  SetMetadata,
  type DynamicModule,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';

export const THROTTLE_OPTIONS_KEY = 'FINDIT_THROTTLE_OPTIONS';

export interface ThrottleRule {
  limit: number;
  ttl: number;
}

export function Throttle(options: { default?: ThrottleRule }): MethodDecorator {
  return SetMetadata(THROTTLE_OPTIONS_KEY, options.default ?? null);
}

@Injectable()
export class ThrottlerGuard implements CanActivate {
  private readonly hits = new Map<string, { count: number; resetAt: number }>();

  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest();
    const override = this.reflector.getAllAndOverride<ThrottleRule | null>(
      THROTTLE_OPTIONS_KEY,
      [context.getHandler(), context.getClass()],
    );
    const limit = override?.limit ?? 60;
    const ttl = override?.ttl ?? 60_000;
    const ip = req?.ip ?? req?.socket?.remoteAddress ?? 'unknown';
    const route = `${context.getClass().name}:${context.getHandler().name}`;
    const key = `${ip}:${route}`;
    const now = Date.now();
    if (this.hits.size > 5000) {
      for (const [k, v] of this.hits) {
        if (v.resetAt <= now) this.hits.delete(k);
      }
      if (this.hits.size > 10000) this.hits.clear();
    }
    const entry = this.hits.get(key);

    if (!entry || entry.resetAt <= now) {
      this.hits.set(key, { count: 1, resetAt: now + ttl });
      return true;
    }

    if (entry.count >= limit) {
      throw new HttpException(
        'Terlalu banyak permintaan, coba lagi beberapa saat.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    entry.count += 1;
    return true;
  }
}

@Module({})
export class ThrottlerModule {
  static forRoot(_options?: ThrottleRule[]): DynamicModule {
    return {
      module: ThrottlerModule,
      providers: [ThrottlerGuard],
      exports: [ThrottlerGuard],
    };
  }
}
