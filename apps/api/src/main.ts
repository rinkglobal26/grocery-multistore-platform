import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { FastifyAdapter, NestFastifyApplication } from '@nestjs/platform-fastify';
import fastifyCookie from '@fastify/cookie';
import fastifyCors from '@fastify/cors';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create<NestFastifyApplication>(
    AppModule,
    new FastifyAdapter({ logger: process.env.NODE_ENV !== 'production' }),
  );

  await app.register(fastifyCookie);
  await app.register(fastifyCors, {
    origin: (origin, cb) => {
      // Allow any *.localhost in dev, configured allowlist in prod.
      if (!origin) return cb(null, true);
      const allow =
        /^https?:\/\/([a-z0-9-]+\.)*localhost(:\d+)?$/.test(origin) ||
        (process.env.CORS_ALLOWED_ORIGINS ?? '').split(',').includes(origin);
      cb(null, allow);
    },
    credentials: true,
  });

  app.setGlobalPrefix('v1');

  const port = Number(process.env.PORT ?? 4000);
  await app.listen({ port, host: '0.0.0.0' });
  console.log(`🟢  GroceryOS API listening on http://localhost:${port}/v1`);
}

bootstrap().catch((err) => {
  console.error('Failed to start API', err);
  process.exit(1);
});
