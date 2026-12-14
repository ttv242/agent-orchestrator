import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as amqp from 'amqplib';
import { retryWithBackoff } from '../common/retry.util';

function normalizeAmqpUrl(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    parsed.username = encodeURIComponent(decodeURIComponent(parsed.username));
    parsed.password = encodeURIComponent(decodeURIComponent(parsed.password));
    return parsed.toString();
  } catch {
    const match = rawUrl.match(/^(amqps?:\/\/)([^:]+):(.*)@([^@]+)$/);
    if (!match) return rawUrl;
    const [, scheme, user, pass, hostAndPath] = match;
    const encUser = encodeURIComponent(user);
    const encPass = encodeURIComponent(pass);
    return `${scheme}${encUser}:${encPass}@${hostAndPath}`;
  }
}


@Injectable()
export class RabbitMqService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RabbitMqService.name);
  private connection: Awaited<ReturnType<typeof amqp.connect>> | null = null;
  private channel: Awaited<ReturnType<Awaited<ReturnType<typeof amqp.connect>>['createChannel']>> | null = null;

  constructor(private readonly config: ConfigService) {}

  async onModuleInit() {
    const url = normalizeAmqpUrl(this.config.getOrThrow<string>('RABBITMQ_URL'));

    await retryWithBackoff(async () => {
      const conn = await amqp.connect(url);
      conn.on('error', (err) => {
        this.logger.warn(`RabbitMQ connection error: ${err.message}`);
      });
      conn.on('close', () => {
        this.logger.warn('RabbitMQ connection closed');
        this.channel = null;
        this.connection = null;
      });
      const ch = await conn.createChannel();
      this.connection = conn;
      this.channel = ch;
    }, 5, 1000);

    this.logger.log('Connected to RabbitMQ and opened channel');
  }

  isConnected(): boolean {
    return Boolean(this.connection && this.channel);
  }

  getChannel() {
    return this.channel;
  }

  async onModuleDestroy() {
    await this.channel?.close().catch(() => undefined);
    await this.connection?.close().catch(() => undefined);
  }
}
