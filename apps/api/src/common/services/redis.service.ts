import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';

@Injectable()
export class RedisService implements OnModuleDestroy {
  private client: Redis | null = null;
  private isConnected = false;
  private readonly fallbackMemory = new Map<string, { value: string; expiresAt: number | null }>();

  constructor(private readonly config: ConfigService) {
    const url = this.config.get<string>('REDIS_URL');
    if (url && process.env.NODE_ENV !== 'test') {
      try {
        this.client = new Redis(url, {
          lazyConnect: true,
          maxRetriesPerRequest: 1,
          enableOfflineQueue: false,
          retryStrategy: () => null,
        });
        this.client.on('ready', () => {
          this.isConnected = true;
        });
        this.client.on('error', () => {
          this.isConnected = false;
        });
        this.client.connect().catch(() => {
          this.isConnected = false;
        });
      } catch {
        this.client = null;
      }
    }
  }

  getMode(): 'live' | 'sandbox' {
    return this.isConnected ? 'live' : 'sandbox';
  }

  async get(key: string): Promise<string | null> {
    if (this.client && this.isConnected) {
      try {
        return await this.client.get(key);
      } catch {
        // Fallback below
      }
    }
    const entry = this.fallbackMemory.get(key);
    if (!entry) return null;
    if (entry.expiresAt && Date.now() > entry.expiresAt) {
      this.fallbackMemory.delete(key);
      return null;
    }
    return entry.value;
  }

  async set(key: string, value: string, ttlSeconds?: number): Promise<void> {
    if (this.client && this.isConnected) {
      try {
        if (ttlSeconds) {
          await this.client.set(key, value, 'EX', ttlSeconds);
        } else {
          await this.client.set(key, value);
        }
        return;
      } catch {
        // Fallback below
      }
    }
    this.fallbackMemory.set(key, {
      value,
      expiresAt: ttlSeconds ? Date.now() + ttlSeconds * 1000 : null,
    });
  }

  async del(key: string): Promise<void> {
    if (this.client && this.isConnected) {
      try {
        await this.client.del(key);
      } catch {
        // Ignore
      }
    }
    this.fallbackMemory.delete(key);
  }

  async delByPrefix(prefix: string): Promise<void> {
    for (const k of this.fallbackMemory.keys()) {
      if (k.startsWith(prefix)) this.fallbackMemory.delete(k);
    }
    if (this.client && this.isConnected) {
      try {
        const keys = await this.client.keys(`${prefix}*`);
        if (keys.length > 0) await this.client.del(...keys);
      } catch {
        // Ignore
      }
    }
  }

  async onModuleDestroy(): Promise<void> {
    if (this.client) {
      await this.client.quit().catch(() => undefined);
    }
  }
}
