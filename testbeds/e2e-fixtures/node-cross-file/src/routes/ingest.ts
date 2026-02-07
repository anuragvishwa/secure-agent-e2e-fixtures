import express from 'express';
import { processPayload } from '../services/processor';

const app = express();
app.use(express.json());

app.post('/ingest', (req, res) => {
  const payload = req.body.payload;
  processPayload(payload);
  res.json({ ok: true });
});

export default app;
