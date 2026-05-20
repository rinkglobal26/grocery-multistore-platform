import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { FastifyAdapter, NestFastifyApplication } from '@nestjs/platform-fastify';
import fastifyCookie from '@fastify/cookie';
import fastifyCors from '@fastify/cors';
import { AppModule } from './app.module';

async function bootstrap() {
  const adapter = new FastifyAdapter({ logger: process.env.NODE_ENV !== 'production' });

  // Capture the raw JSON body on every request and stash it on req.rawBody.
  // The Stripe webhook needs the unparsed bytes for signature verification.
  // For other routes the JSON-parsed body is still available the usual way.
  const fastify = adapter.getInstance();
  fastify.removeContentTypeParser('application/json');
  fastify.addContentTypeParser(
    'application/json',
    { parseAs: 'buffer' },
    (req, body, done) => {
      (req as any).rawBody = body as Buffer;
      try {
        const parsed = (body as Buffer).length ? JSON.parse((body as Buffer).toString()) : {};
        done(null, parsed);
      } catch (err) {
        done(err as Error, undefined);
      }
    },
  );

  const app = await NestFactory.create<NestFastifyApplication>(AppModule, adapter, {
    bodyParser: false,
  });

  await app.register(fastifyCookie);
  await app.register(fastifyCors, {
    origin: (origin, cb) => {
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
