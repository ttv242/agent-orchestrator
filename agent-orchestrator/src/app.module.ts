import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
import * as Joi from 'joi';
import { AppController } from './app.controller';
import { retryWithBackoff } from './common/retry.util';
import { InfraModule } from './infra/infra.module';
import { LlmTestLog, LlmTestLogSchema } from './llm/llm-test-log.schema';
import { LlmService } from './llm/llm.service';

const nonPlaceholderSecret = Joi.string()
  .required()
  .custom((value, helpers) => {
    if (/^(sk-replace|replace_with)/i.test(String(value).trim())) {
      return helpers.error('any.invalid');
    }
    return value;
  }, 'reject placeholder secret');

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      validationSchema: Joi.object({
        NODE_ENV: Joi.string()
          .valid('development', 'production', 'test')
          .default('production'),
        PORT: Joi.number().default(3000),
        MONGO_URI: Joi.string().required(),
        REDIS_HOST: Joi.string().required(),
        REDIS_PORT: Joi.number().default(6379),
        REDIS_PASSWORD: nonPlaceholderSecret,
        RABBITMQ_URL: Joi.string().required(),
        LITELLM_BASE_URL: Joi.string().uri().required(),
        LITELLM_MASTER_KEY: nonPlaceholderSecret,
      }),
    }),
    MongooseModule.forRootAsync({
      inject: [ConfigService],
      useFactory: async (config: ConfigService) => {
        const uri = config.getOrThrow<string>('MONGO_URI');
        return retryWithBackoff(async () => ({ uri }), 5, 1000);
      },
    }),
    MongooseModule.forFeature([{ name: LlmTestLog.name, schema: LlmTestLogSchema }]),
    InfraModule,
  ],
  controllers: [AppController],
  providers: [LlmService],
})
export class AppModule {}
