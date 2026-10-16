import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { AppConfigService } from './core/config/app-config.service';
import { configureApp } from './core/configure-app';
import { AppLogger } from './core/logging/app-logger.service';

async function bootstrap() {
  // Buffer Nest's startup logs until our logger is ready, so every line has the same format.
  const app = await NestFactory.create(AppModule, { bufferLogs: true });
  configureApp(app);

  const config = app.get(AppConfigService);
  await app.listen(config.app.port);
  app.get(AppLogger).log(
    { msg: 'Qaryati API started', port: config.app.port, env: config.app.env, prefix: `/${config.app.apiPrefix}` },
    'Bootstrap',
  );
}
void bootstrap();
