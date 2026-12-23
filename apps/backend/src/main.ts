import { buildApp } from './app.js';

const app = buildApp();
const port = Number(process.env.PORT ?? 4317);

try {
  await app.listen({ host: '127.0.0.1', port });
} catch (error) {
  app.log.error(error, 'Backend failed to start');
  process.exitCode = 1;
}
