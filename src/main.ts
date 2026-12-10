import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { configureApp } from './app.setup.js';

async function bootstrap() {
  const app = configureApp(await NestFactory.create(AppModule));
  // Lets a front end on another origin (e.g. Vite on :5173) call the API.
  app.enableCors();
  await app.listen(app.get(ConfigService).getOrThrow<number>('PORT'));
}

await bootstrap();
