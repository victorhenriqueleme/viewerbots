import secrets
import sqlite3
import time
from typing import Annotated
from datetime import datetime, timezone

import psutil
from fastapi import Cookie, Depends, FastAPI, HTTPException, Response, status
from fastapi.middleware.cors import CORSMiddleware
from werkzeug.security import check_password_hash

from .config import get_settings
from .database import (
    create_user,
    create_proxy_provider,
    delete_proxy_provider,
    get_settings_map,
    get_user_by_username,
    initialize_database,
    list_proxy_providers,
    list_users,
    update_proxy_provider,
    upsert_settings,
    user_owns_proxy_provider,
)
from .schemas import (
    AdminCreateUserRequest,
    AdminSettingsResponse,
    AdminSettingsUpdate,
    AdminUser,
    AdminUsersResponse,
    BotStatsResponse,
    BotStatus,
    HealthResponse,
    LoginRequest,
    MessageResponse,
    ProfileResponse,
    ProxyProviderCreate,
    ProxyProviderPublic,
    ProxyProvidersResponse,
    ProxyProviderUpdate,
    ProxyDiagnosticsResponse,
    ProxySourcesResponse,
    RegisterRequest,
    UserProfile,
)
from .proxy_sources import ProxySource, build_proxy_sources_response_from_sources

settings = get_settings()

app = FastAPI(title=settings.app_name)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.allowed_origins,
    allow_credentials=True,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["Content-Type", "Authorization", "X-CSRF-TOKEN"],
)

_sessions: dict[str, str] = {}
_bot_status = BotStatus()
_last_channel: str | None = None


@app.on_event("startup")
def startup() -> None:
    initialize_database(settings)


def _current_user(access_token: Annotated[str | None, Cookie()] = None) -> dict:
    if not access_token or access_token not in _sessions:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Not authenticated")

    username = _sessions[access_token]
    user = get_user_by_username(settings.database_path, username)
    if not user:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid session")
    return user


def _admin_user(user: Annotated[dict, Depends(_current_user)]) -> dict:
    if user.get("role") != "admin":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Admin access required")
    return user


def _dashboard_settings() -> AdminSettingsResponse:
    values = get_settings_map(
        settings.database_path,
        ["proxy_source_urls", "proxy_source_timeout_seconds"],
    )
    timeout_value = values.get(
        "proxy_source_timeout_seconds",
        str(settings.proxy_source_timeout_seconds),
    )
    try:
        timeout_seconds = float(timeout_value)
    except ValueError:
        timeout_seconds = settings.proxy_source_timeout_seconds

    return AdminSettingsResponse(
        proxy_source_urls=values.get("proxy_source_urls", settings.proxy_source_urls),
        proxy_source_timeout_seconds=timeout_seconds,
    )


def _public_provider(provider: dict) -> ProxyProviderPublic:
    return ProxyProviderPublic(
        id=provider["id"],
        owner_user_id=provider.get("owner_user_id"),
        name=provider["name"],
        url=provider["url"],
        auth_type=provider["auth_type"],
        auth_header_name=provider["auth_header_name"],
        username=provider["username"],
        enabled=bool(provider["enabled"]),
        timeout_seconds=provider["timeout_seconds"],
        has_secret=bool(provider["secret"]),
        created_at=provider["created_at"],
        updated_at=provider["updated_at"],
    )


def _configured_proxy_sources(user: dict) -> list[ProxySource]:
    return [
        ProxySource(
            provider_id=provider["id"],
            name=provider["name"],
            url=provider["url"],
            auth_type=provider["auth_type"],
            auth_header_name=provider["auth_header_name"],
            username=provider["username"],
            secret=provider["secret"],
            timeout_seconds=provider["timeout_seconds"],
        )
        for provider in list_proxy_providers(
            settings.database_path,
            enabled_only=True,
            owner_user_id=user["id"],
            include_global=True,
        )
    ]


@app.get("/health", response_model=HealthResponse)
def health_check() -> HealthResponse:
    return HealthResponse(service=settings.app_name, environment=settings.environment)


@app.post("/auth/register", response_model=MessageResponse)
def register(payload: RegisterRequest) -> MessageResponse:
    try:
        create_user(
            settings.database_path,
            username=payload.username,
            email=str(payload.email),
            twitch_username=payload.TwitchUsername,
            password=payload.password,
        )
    except sqlite3.IntegrityError:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Username already exists") from None

    return MessageResponse(message="Account created successfully")


@app.post("/auth/login", response_model=MessageResponse)
def login(payload: LoginRequest, response: Response) -> MessageResponse:
    user = get_user_by_username(settings.database_path, payload.username)
    if not user or not check_password_hash(user["password_hash"], payload.password):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid username or password")

    token = secrets.token_urlsafe(32)
    _sessions[token] = payload.username
    response.set_cookie(
        "access_token",
        token,
        httponly=True,
        samesite="lax",
        secure=settings.session_cookie_secure,
        max_age=60 * 60 * 8,
    )
    return MessageResponse(message="Logged in successfully")


@app.post("/auth/logout", response_model=MessageResponse)
def logout(response: Response, access_token: Annotated[str | None, Cookie()] = None) -> MessageResponse:
    if access_token:
        _sessions.pop(access_token, None)
    response.delete_cookie("access_token")
    return MessageResponse(message="Logged out successfully")


@app.get("/users/profile", response_model=ProfileResponse)
def profile(user: Annotated[dict[str, str], Depends(_current_user)]) -> ProfileResponse:
    return ProfileResponse(
        user=UserProfile(
            username=user["username"],
            email=user["email"],
            TwitchUsername=user["twitch_username"],
            role=user["role"],
        )
    )


@app.get("/users/subscription")
def subscription(_: Annotated[dict[str, str], Depends(_current_user)]) -> dict[str, str]:
    return {"status": "inactive", "plan": "none"}


@app.get("/users/proxy-providers", response_model=ProxyProvidersResponse)
def user_proxy_providers(user: Annotated[dict, Depends(_current_user)]) -> ProxyProvidersResponse:
    return ProxyProvidersResponse(
        providers=[
            _public_provider(provider)
            for provider in list_proxy_providers(
                settings.database_path,
                owner_user_id=user["id"],
            )
        ]
    )


@app.post("/users/proxy-providers", response_model=MessageResponse)
def user_create_proxy_provider(
    payload: ProxyProviderCreate,
    user: Annotated[dict, Depends(_current_user)],
) -> MessageResponse:
    values = payload.model_dump()
    values["owner_user_id"] = user["id"]
    try:
        create_proxy_provider(settings.database_path, values)
    except sqlite3.IntegrityError:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Provider name already exists") from None
    return MessageResponse(message="Proxy provider created successfully")


@app.put("/users/proxy-providers/{provider_id}", response_model=MessageResponse)
def user_update_proxy_provider(
    provider_id: int,
    payload: ProxyProviderUpdate,
    user: Annotated[dict, Depends(_current_user)],
) -> MessageResponse:
    if not user_owns_proxy_provider(settings.database_path, provider_id, user["id"]):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Provider not found")

    values = payload.model_dump()
    values["owner_user_id"] = user["id"]
    try:
        update_proxy_provider(settings.database_path, provider_id, values)
    except sqlite3.IntegrityError:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Provider name already exists") from None
    return MessageResponse(message="Proxy provider updated successfully")


@app.delete("/users/proxy-providers/{provider_id}", response_model=MessageResponse)
def user_delete_proxy_provider(
    provider_id: int,
    user: Annotated[dict, Depends(_current_user)],
) -> MessageResponse:
    if not user_owns_proxy_provider(settings.database_path, provider_id, user["id"]):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Provider not found")
    delete_proxy_provider(settings.database_path, provider_id)
    return MessageResponse(message="Proxy provider deleted successfully")


@app.get("/admin/users", response_model=AdminUsersResponse)
def admin_users(_: Annotated[dict, Depends(_admin_user)]) -> AdminUsersResponse:
    return AdminUsersResponse(
        users=[
            AdminUser(
                id=user["id"],
                username=user["username"],
                email=user["email"],
                TwitchUsername=user["twitch_username"],
                role=user["role"],
                created_at=user["created_at"],
                updated_at=user["updated_at"],
            )
            for user in list_users(settings.database_path)
        ]
    )


@app.post("/admin/users", response_model=MessageResponse)
def admin_create_user(
    payload: AdminCreateUserRequest,
    _: Annotated[dict, Depends(_admin_user)],
) -> MessageResponse:
    try:
        create_user(
            settings.database_path,
            username=payload.username,
            email=str(payload.email),
            twitch_username=payload.TwitchUsername,
            password=payload.password,
            role=payload.role,
        )
    except sqlite3.IntegrityError:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Username already exists") from None

    return MessageResponse(message="User created successfully")


@app.get("/admin/settings", response_model=AdminSettingsResponse)
def admin_settings(_: Annotated[dict, Depends(_admin_user)]) -> AdminSettingsResponse:
    return _dashboard_settings()


@app.put("/admin/settings", response_model=AdminSettingsResponse)
def admin_update_settings(
    payload: AdminSettingsUpdate,
    _: Annotated[dict, Depends(_admin_user)],
) -> AdminSettingsResponse:
    upsert_settings(
        settings.database_path,
        {
            "proxy_source_urls": payload.proxy_source_urls,
            "proxy_source_timeout_seconds": str(payload.proxy_source_timeout_seconds),
        },
    )
    return _dashboard_settings()


@app.get("/admin/proxy-providers", response_model=ProxyProvidersResponse)
def admin_proxy_providers(_: Annotated[dict, Depends(_admin_user)]) -> ProxyProvidersResponse:
    return ProxyProvidersResponse(
        providers=[
            _public_provider(provider)
            for provider in list_proxy_providers(settings.database_path)
        ]
    )


@app.post("/admin/proxy-providers", response_model=MessageResponse)
def admin_create_proxy_provider(
    payload: ProxyProviderCreate,
    _: Annotated[dict, Depends(_admin_user)],
) -> MessageResponse:
    try:
        create_proxy_provider(settings.database_path, payload.model_dump())
    except sqlite3.IntegrityError:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Provider name already exists") from None
    return MessageResponse(message="Proxy provider created successfully")


@app.put("/admin/proxy-providers/{provider_id}", response_model=MessageResponse)
def admin_update_proxy_provider(
    provider_id: int,
    payload: ProxyProviderUpdate,
    _: Annotated[dict, Depends(_admin_user)],
) -> MessageResponse:
    try:
        updated = update_proxy_provider(settings.database_path, provider_id, payload.model_dump())
    except sqlite3.IntegrityError:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Provider name already exists") from None

    if not updated:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Provider not found")
    return MessageResponse(message="Proxy provider updated successfully")


@app.delete("/admin/proxy-providers/{provider_id}", response_model=MessageResponse)
def admin_delete_proxy_provider(
    provider_id: int,
    _: Annotated[dict, Depends(_admin_user)],
) -> MessageResponse:
    if not delete_proxy_provider(settings.database_path, provider_id):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Provider not found")
    return MessageResponse(message="Proxy provider deleted successfully")


@app.get("/api/proxy-sources", response_model=ProxySourcesResponse)
def proxy_sources(user: Annotated[dict, Depends(_current_user)]) -> ProxySourcesResponse:
    dashboard_settings = _dashboard_settings()
    return build_proxy_sources_response_from_sources(
        sources=_configured_proxy_sources(user),
        default_timeout_seconds=dashboard_settings.proxy_source_timeout_seconds,
    )


@app.get("/api/proxy-diagnostics", response_model=ProxyDiagnosticsResponse)
def proxy_diagnostics(user: Annotated[dict, Depends(_current_user)]) -> ProxyDiagnosticsResponse:
    dashboard_settings = _dashboard_settings()
    started_at = time.perf_counter()
    report = build_proxy_sources_response_from_sources(
        sources=_configured_proxy_sources(user),
        default_timeout_seconds=dashboard_settings.proxy_source_timeout_seconds,
    )
    return ProxyDiagnosticsResponse(
        **report.model_dump(),
        tested_at=datetime.now(timezone.utc).isoformat(),
        duration_ms=round((time.perf_counter() - started_at) * 1000),
        unhealthy_sources=report.configured_sources - report.healthy_sources,
    )


@app.post("/api/bot/start")
async def start_bot() -> None:
    raise HTTPException(
        status_code=status.HTTP_403_FORBIDDEN,
        detail="Automation is disabled in the supported dashboard runtime.",
    )


@app.post("/api/bot/stop", response_model=MessageResponse)
@app.post("/api/dashboard/stop", response_model=MessageResponse)
def stop_runtime() -> MessageResponse:
    global _bot_status
    _bot_status = BotStatus(state="stopped", message="No supported bot process is running")
    return MessageResponse(message="No supported automation process is running")


@app.get("/api/bot/stats", response_model=BotStatsResponse)
@app.get("/api/dashboard/stats", response_model=BotStatsResponse)
def dashboard_stats() -> BotStatsResponse:
    return BotStatsResponse(
        channel_name=_last_channel,
        status=_bot_status,
        system_metrics={
            "cpu": psutil.cpu_percent(interval=None) or 0,
            "memory": psutil.virtual_memory().percent or 0,
            "network_up": 0,
            "network_down": 0,
        },
    )


@app.get("/api/bot/status", response_model=BotStatsResponse)
@app.get("/api/dashboard/status", response_model=BotStatsResponse)
def dashboard_status() -> BotStatsResponse:
    return dashboard_stats()
