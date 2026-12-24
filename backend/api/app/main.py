from fastapi import FastAPI

app = FastAPI(title="Twiggy API")


@app.get("/health")
def health():
    return {"status": "ok"}
