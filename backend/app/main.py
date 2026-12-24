"""FastAPI application. Run it with `uvicorn app.main:app` from backend/."""
from fastapi import FastAPI

from app.routes import property

app = FastAPI(
    title="Property Investment Calculator API",
    description="Loan, holding cost and cash flow analysis. Money is integer cents.",
    version="3.0.0",
    docs_url=None,
    redoc_url=None,
    openapi_url=None,
)
# No CORS: the page calls /api on its own origin, through nginx or the Next.js rewrite.
app.include_router(property.router)


@app.get("/health")
def health() -> dict:
    """Say that the process is up. It has no dependencies to check."""
    return {"status": "ok"}
