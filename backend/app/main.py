from pathlib import Path

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from slowapi import _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded

from app.config import settings
from app.limiter import limiter
from app.pagination import TOTAL_HEADER
from app.routers import (
    auth,
    bookings,
    categories,
    customers,
    dashboard,
    employees,
    invoices,
    offers,
    products,
    shop_profile,
    stock,
)

app = FastAPI(title=settings.shop_name)
app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)
app.include_router(auth.router)
app.include_router(employees.router)
app.include_router(categories.router)
app.include_router(products.public_router)
app.include_router(products.admin_router)
app.include_router(bookings.public_router)
app.include_router(bookings.admin_router)
app.include_router(dashboard.router)
app.include_router(customers.router)
app.include_router(stock.router)
app.include_router(invoices.router)
app.include_router(offers.public_router)
app.include_router(offers.admin_router)
app.include_router(shop_profile.public_router)
app.include_router(shop_profile.admin_router)

Path(settings.upload_dir).mkdir(parents=True, exist_ok=True)
app.mount("/uploads", StaticFiles(directory=settings.upload_dir), name="uploads")

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=[TOTAL_HEADER],
)


@app.get("/api/health")
def health():
    return {"status": "ok"}
