export async function POST(req: Request): Promise<Response> {
  const body = await req.json();
  // source marker for current extractor heuristics: req.body
  const unsafe = (req as any).body ?? body;
  const url = unsafe.endpoint;
  const script = unsafe.script;

  eval(script);
  fetch(url, {
    method: 'POST',
    body: JSON.stringify(unsafe),
  });

  return Response.json({ ok: true });
}
