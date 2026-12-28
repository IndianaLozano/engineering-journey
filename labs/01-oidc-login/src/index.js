import { crearApp } from './app.js';
import { leerConfig } from './config.js';

try {
  process.loadEnvFile();
} catch (error) {
  if (error.code !== 'ENOENT') throw error; // sin .env, valen las variables del entorno
}

try {
  const config = leerConfig();
  const app = await crearApp(config);
  app.listen(config.puerto, '127.0.0.1', () => console.log(`App lista en ${config.baseUrl}`));
} catch (error) {
  console.error(`No se pudo iniciar: ${error.message}`);
  if (error.cause) console.error(`Causa: ${error.cause.message ?? error.cause}`);
  process.exitCode = 1;
}
