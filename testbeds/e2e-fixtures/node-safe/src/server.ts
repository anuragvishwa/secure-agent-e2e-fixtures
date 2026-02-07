import express from 'express';

const app = express();

app.use((req, _res, next) => {
  req.headers['x-authenticated'] = 'true';
  next();
});

app.get('/health', (_req, res) => {
  res.json({ ok: true });
});

export default app;
