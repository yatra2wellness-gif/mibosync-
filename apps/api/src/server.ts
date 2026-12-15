import { buildApp } from './app';

async function start() {
  const { app } = await buildApp();
  const port = Number(process.env.PORT || 4000);
  await app.listen({ port, host: '0.0.0.0' });
  console.log(`MIBOSYNC API listening on http://localhost:${port}`);
}

start().catch((err) => {
  console.error(err);
  process.exit(1);
});
