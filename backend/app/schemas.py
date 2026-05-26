from pydantic import BaseModel, EmailStr, Field


class HealthResponse(BaseModel):
    status: str = "ok"
    service: str
    environment: str


class RegisterRequest(BaseModel):
    username: str = Field(min_length=3, max_length=20)
    email: EmailStr
    TwitchUsername: str = Field(min_length=1, max_length=50)
    password: str = Field(min_length=8)


class LoginRequest(BaseModel):
    username: str = Field(min_length=1)
    password: str = Field(min_length=1)


class UserProfile(BaseModel):
    username: str
    email: EmailStr
    TwitchUsername: str
    role: str = "user"


class ProfileResponse(BaseModel):
    user: UserProfile


class MessageResponse(BaseModel):
    message: str


class AdminUser(BaseModel):
    id: int
    username: str
    email: EmailStr
    TwitchUsername: str
    role: str
    created_at: str
    updated_at: str


class AdminUsersResponse(BaseModel):
    users: list[AdminUser] = Field(default_factory=list)


class AdminCreateUserRequest(RegisterRequest):
    role: str = Field(default="user", pattern="^(user|admin)$")


class AdminSettingsResponse(BaseModel):
    proxy_source_urls: str = ""
    proxy_source_timeout_seconds: float = 8.0


class AdminSettingsUpdate(BaseModel):
    proxy_source_urls: str = ""
    proxy_source_timeout_seconds: float = Field(default=8.0, ge=1, le=60)


class ProxyProviderBase(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    url: str = Field(min_length=8, max_length=2000)
    auth_type: str = Field(default="none", pattern="^(none|bearer|basic|header)$")
    auth_header_name: str = Field(default="", max_length=120)
    username: str = Field(default="", max_length=200)
    enabled: bool = True
    timeout_seconds: float = Field(default=8.0, ge=1, le=60)


class ProxyProviderCreate(ProxyProviderBase):
    secret: str = Field(default="", max_length=2000)


class ProxyProviderUpdate(ProxyProviderBase):
    secret: str | None = Field(default=None, max_length=2000)


class ProxyProviderPublic(ProxyProviderBase):
    id: int
    owner_user_id: int | None = None
    has_secret: bool = False
    created_at: str
    updated_at: str


class ProxyProvidersResponse(BaseModel):
    providers: list[ProxyProviderPublic] = Field(default_factory=list)


class ProxySourceSummary(BaseModel):
    provider_id: int | None = None
    name: str
    url: str
    status: str
    http_status: int | None = None
    latency_ms: int | None = None
    total_lines: int = 0
    valid_entries: int = 0
    unique_entries: int = 0
    error: str | None = None


class ProxySourcesResponse(BaseModel):
    configured_sources: int
    healthy_sources: int
    total_valid_entries: int
    total_unique_entries: int
    sources: list[ProxySourceSummary] = Field(default_factory=list)


class ProxyDiagnosticsResponse(ProxySourcesResponse):
    tested_at: str
    duration_ms: int
    unhealthy_sources: int


class BotStatus(BaseModel):
    state: str = "disabled"
    message: str = "Automation is disabled in the supported dashboard runtime."
    proxy_count: int = 0
    proxy_loading_progress: int = 0
    startup_progress: int = 0


class BotStatsResponse(BaseModel):
    active_threads: int = 0
    total_proxies: int = 0
    alive_proxies: int = 0
    request_count: int = 0
    is_running: bool = False
    channel_name: str | None = None
    config: dict = Field(default_factory=dict)
    status: BotStatus = Field(default_factory=BotStatus)
    system_metrics: dict = Field(
        default_factory=lambda: {
            "cpu": 0,
            "memory": 0,
            "network_up": 0,
            "network_down": 0,
        }
    )
