from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    database_url: str = "postgresql+psycopg://postgres:postgres@localhost:5433/shop"
    jwt_secret: str = "change-me-in-production-0123456789abcdef"
    shop_name: str = "Sandip Mobile"
    shop_address: str = "Shop No. 1, Main Road, Your City - 000000"
    shop_phone: str = "+91 99999 99999"
    shop_gstin: str = ""  # optional; printed on the invoice when set
    upload_dir: str = "uploads"
    app_env: str = "development"
    cors_origins: list[str] = ["http://localhost:5173"]


settings = Settings()
