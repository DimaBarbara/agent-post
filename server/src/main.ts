import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { rateLimit } from './common/rate-limit';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.enableShutdownHooks();
  app.use(rateLimit());
  await app.listen(Number(process.env.PORT ?? 8787), process.env.HOST ?? '127.0.0.1');
}
void bootstrap();
