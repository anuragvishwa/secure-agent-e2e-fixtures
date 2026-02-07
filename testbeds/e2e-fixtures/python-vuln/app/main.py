from fastapi import FastAPI, Request

app = FastAPI()

@app.post('/unsafe')
async def unsafe_route(request: Request):
    body = await request.json()
    return {'received': body}
