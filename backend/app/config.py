from pydantic import field_validator, model_validator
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

    @field_validator("app_env")
    @classmethod
    def _normalise_env(cls, v: str) -> str:
        # Only an explicit dev/test value is non-production, so "Production" or "prod" cannot bypass the guards.
        v = v.strip().lower()
        return v if v in {"development", "dev", "test"} else "production"

    @model_validator(mode="after")
    def _require_strong_secret_in_production(self):
        if self.app_env == "production" and (
            len(self.jwt_secret.encode()) < 32 or self.jwt_secret.startswith("change-me")
        ):
            raise ValueError("JWT_SECRET must be 32+ bytes and not a placeholder when APP_ENV=production")
        return self

    @model_validator(mode="after")
    def _require_real_shop_details_in_production(self):
        if self.app_env == "production":
            fields = type(self).model_fields
            for name, label in (("shop_phone", "SHOP_PHONE"), ("shop_address", "SHOP_ADDRESS")):
                if getattr(self, name).strip() in {"", fields[name].default}:
                    raise ValueError(f"{label} must be set to the real shop detail when APP_ENV=production")
        return self


settings = Settings()
