from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    database_url: str = "postgresql+psycopg://postgres:postgres@localhost:5433/shop"
    jwt_secret: str = "change-me-in-production-0123456789abcdef"
    shop_name: str = "Sandip Mobile"
    upload_dir: str = "uploads"
    app_env: str = "development"
    cors_origins: list[str] = ["http://localhost:5173"]


settings = Settings()
