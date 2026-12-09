import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import helmet from 'helmet';
import { AppModule } from './app.module.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  const configService = app.get(ConfigService);
  const frontendUrl = configService.get<string>('FRONTEND_URL') ?? 'http://localhost:4200';

  const trustProxyHops = configService.get<string>('TRUST_PROXY_HOPS');
  if (trustProxyHops) {
    const hops = Number(trustProxyHops);
    if (!Number.isInteger(hops) || hops < 1 || hops > 5) {
      throw new Error('TRUST_PROXY_HOPS must be an integer between 1 and 5');
    }
    app.getHttpAdapter().getInstance().set('trust proxy', hops);
  }

  // NestJS exposes an API only; Angular is served separately in development/production.
  app.use(helmet({ contentSecurityPolicy: false }));

  app.enableCors({
    origin: frontendUrl.split(',').map((url) => url.trim()),
    credentials: true,
  });
  app.useGlobalPipes(
    new ValidationPipe({
      transform: true,
      whitelist: true,
      forbidNonWhitelisted: true,
    }),
  );

  const port = Number.parseInt(configService.get<string>('PORT') ?? '3000', 10);
  if (!Number.isInteger(port) || port < 1 || port > 65_535) {
    throw new Error('PORT must be a valid TCP port');
  }
  await app.listen(port, '0.0.0.0');
}
await bootstrap();
