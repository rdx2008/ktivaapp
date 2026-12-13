import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module';
import { config } from './config';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { rawBody: true }); // a assinatura da Kiwify é sobre o corpo original
  app.set('trust proxy', true);
  app.disable('x-powered-by');
  app.enableShutdownHooks();
  await app.listen(config.port, '0.0.0.0');
  new Logger('Bootstrap').log(`API em http://localhost:${config.port} (domínio raiz: ${config.platformDomain})`);
}

void bootstrap();
