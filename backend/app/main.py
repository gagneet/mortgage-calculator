from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.routes import property

app = FastAPI(
    title="Property Investment Calculator API",
    description="Backend API for property investment calculations and scenario analysis",
    version="2.0.0"
)

# Configure CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:3000",
        "http://localhost:3010",
        "https://property.gagneet.com",
        "https://api.property.gagneet.com",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Include routers
app.include_router(property.router)

@app.get("/")
def root():
    return {
        "message": "Property Investment Calculator API",
        "version": "2.0.0",
        "status": "running"
    }

@app.get("/health")
def health():
    return {"status": "ok"}

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)
