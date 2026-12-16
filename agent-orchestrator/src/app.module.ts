import { SocialPostsModule } from "./social-posts/social-posts.module";
import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { ProjectScanController } from './admin/project-scan.controller';
import { ProjectScanService } from './admin/project-scan.service';
import { MongooseModule } from '@nestjs/mongoose';
import * as Joi from 'joi';
import { AppController } from './app.controller';
import { AuthController } from './auth/auth.controller';
import { AdminController } from './auth/admin.controller';
import { AuthService } from './auth/auth.service';
import { User, UserSchema } from './auth/user.schema';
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
  imports: [ SocialPostsModule,
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: [".env", "../.env", "/root/workspaces/.env"],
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
        GOOGLE_CLIENT_ID: Joi.string().required(),
        GOOGLE_CLIENT_SECRET: Joi.string().required(),
        SUPER_ADMIN_EMAIL: Joi.string().email().optional(),
        PUBLIC_BASE_URL: Joi.string().uri().optional(),
        RESEND_API_KEY: Joi.string().allow('').optional(),
        MAIL_FROM: Joi.string().allow('').optional(),
        SMTP_HOST: Joi.string().allow('').optional(),
        SMTP_PORT: Joi.number().optional(),
        SMTP_USER: Joi.string().allow('').optional(),
        SMTP_PASS: Joi.string().allow('').optional(),
      }),
    }),
    MongooseModule.forRootAsync({
      inject: [ConfigService],
      useFactory: async (config: ConfigService) => {
        const uri = config.getOrThrow<string>('MONGO_URI');
        return retryWithBackoff(async () => ({ uri }), 5, 1000);
      },
    }),
    MongooseModule.forFeature([
      { name: LlmTestLog.name, schema: LlmTestLogSchema },
      { name: User.name, schema: UserSchema },
    ]),
    InfraModule,
  ],
  controllers: [AppController, AuthController, ProjectScanController, AdminController],
  providers: [LlmService, AuthService, ProjectScanService],
})
export class AppModule {}
