from functools import lru_cache
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    app_name: str = "ViewerBot API"
    environment: str = "development"
    host: str = "0.0.0.0"
    port: int = 8000
    cors_origins: str = "http://localhost:8080,http://localhost:3000"
    jwt_secret: str = "change-me-in-production"
    session_cookie_secure: bool = False
    database_path: str = "data/dashboard.sqlite3"
    admin_username: str = "admin"
    admin_email: str = "admin@example.com"
    admin_twitch_username: str = "admin"
    admin_password: str = "Admin123!"
    proxy_source_urls: str = ""
    proxy_source_timeout_seconds: float = 8.0

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    @property
    def allowed_origins(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
