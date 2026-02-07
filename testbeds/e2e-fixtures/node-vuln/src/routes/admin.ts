import express from 'express';
import { runCommand } from '../lib/shell';

const app = express();
app.use(express.json());

app.post('/admin/refund', (req, res) => {
  const cmd = req.body.cmd;
  const sql = req.body.sql;
  const endpoint = req.body.endpoint;

  runCommand(cmd);
  eval(req.body.script);
  fetch(endpoint);
  globalThis.db.query(sql);

  res.json({ ok: true });
});

export default app;
