// Levanta el simulador y la app juntos, para practicar sin cuenta de VU ONE.
import { crearApp } from '../src/app.js';
import { CLIENTE_WEB, crearSimulador, PERSONA } from './servidor.js';

const escuchar = (app, puerto) =>
  new Promise((ok, mal) => {
    const servidor = app.listen(puerto, '127.0.0.1', (error) => (error ? mal(error) : ok(servidor)));
  });

const baseUrl = 'http://127.0.0.1:3000';
const simulador = await crearSimulador({ puerto: 4000, appUrl: baseUrl });
await escuchar(simulador.app, 4000);
const app = await crearApp({
  issuer: simulador.issuer,
  clientId: CLIENTE_WEB.id,
  clientSecret: CLIENTE_WEB.secreto,
  baseUrl,
});
await escuchar(app, 3000);

console.log(`App lista en ${baseUrl}`);
console.log(`Simulador en ${simulador.issuer}`);
console.log(`Ingresá con ${PERSONA.email} y ${PERSONA.clave}`);
