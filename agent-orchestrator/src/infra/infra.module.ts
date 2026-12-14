import { Global, Module } from '@nestjs/common';
import { RedisService } from './redis.service';
import { RabbitMqService } from './rabbitmq.service';

@Global()
@Module({
  providers: [RedisService, RabbitMqService],
  exports: [RedisService, RabbitMqService],
})
export class InfraModule {}
