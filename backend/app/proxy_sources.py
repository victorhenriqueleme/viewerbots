from __future__ import annotations

import re
import time
from base64 import b64encode
from dataclasses import dataclass
from urllib.error import HTTPError, URLError
from urllib.parse import urlparse
from urllib.request import Request, urlopen

from .schemas import ProxySourceSummary, ProxySourcesResponse

_PROXY_LINE_RE = re.compile(
    r"^(?:(?:https?|socks4|socks5)://)?"
    r"(?:(?:[^:\s/@]+):(?:[^@\s/]+)@)?"
    r"(?:"
    r"(?:\d{1,3}\.){3}\d{1,3}"
    r"|"
    r"[A-Za-z0-9.-]+\.[A-Za-z]{2,}"
    r")"
    r":\d{2,5}$"
)


@dataclass(frozen=True)
class ProxySource:
    provider_id: int | None
    name: str
    url: str
    auth_type: str = "none"
    auth_header_name: str = ""
    username: str = ""
    secret: str = ""
    timeout_seconds: float | None = None


def parse_proxy_sources(raw_sources: str) -> list[ProxySource]:
    sources: list[ProxySource] = []

    normalized_sources = raw_sources.replace("\n", ",").replace("\r", ",")

    for index, item in enumerate(normalized_sources.split(","), start=1):
        source = item.strip()
        if not source:
            continue

        if "=" in source:
            name, url = source.split("=", 1)
            name = name.strip() or f"source-{index}"
            url = url.strip()
        else:
            url = source
            parsed = urlparse(url)
            name = parsed.netloc or f"source-{index}"

        parsed = urlparse(url)
        if parsed.scheme not in {"http", "https"} or not parsed.netloc:
            sources.append(ProxySource(provider_id=None, name=name, url=url))
            continue

        sources.append(ProxySource(provider_id=None, name=name, url=url))

    return sources


def build_proxy_sources_response(raw_sources: str, timeout_seconds: float) -> ProxySourcesResponse:
    return build_proxy_sources_response_from_sources(
        parse_proxy_sources(raw_sources),
        default_timeout_seconds=timeout_seconds,
    )


def build_proxy_sources_response_from_sources(
    sources: list[ProxySource],
    default_timeout_seconds: float,
) -> ProxySourcesResponse:
    source_results = [
        inspect_proxy_source(source, source.timeout_seconds or default_timeout_seconds)
        for source in sources
    ]
    unique_entries = sum(source.unique_entries for source in source_results)

    return ProxySourcesResponse(
        configured_sources=len(source_results),
        healthy_sources=sum(1 for source in source_results if source.status == "healthy"),
        total_valid_entries=sum(source.valid_entries for source in source_results),
        total_unique_entries=unique_entries,
        sources=source_results,
    )


def inspect_proxy_source(source: ProxySource, timeout_seconds: float) -> ProxySourceSummary:
    parsed = urlparse(source.url)
    if parsed.scheme not in {"http", "https"} or not parsed.netloc:
        return ProxySourceSummary(
            provider_id=source.provider_id,
            name=source.name,
            url=source.url,
            status="invalid",
            error="Source URL must use http or https.",
        )

    started_at = time.perf_counter()
    request = Request(
        source.url,
        headers={
            "Accept": "text/plain,*/*;q=0.8",
            "User-Agent": "TwitchViewerDashboard/1.0",
            **_auth_headers(source),
        },
    )

    try:
        with urlopen(request, timeout=timeout_seconds) as response:
            body = response.read(2_000_000)
            http_status = getattr(response, "status", 200)
    except HTTPError as error:
        return _error_summary(source, started_at, "unhealthy", str(error), error.code)
    except URLError as error:
        return _error_summary(source, started_at, "unhealthy", str(error.reason))
    except TimeoutError:
        return _error_summary(source, started_at, "unhealthy", "Source request timed out.")
    except OSError as error:
        return _error_summary(source, started_at, "unhealthy", str(error))

    text = body.decode("utf-8", errors="ignore")
    entries = [
        line.strip()
        for line in text.splitlines()
        if line.strip() and not line.lstrip().startswith("#")
    ]
    valid_entries = [entry for entry in entries if _looks_like_proxy(entry)]

    return ProxySourceSummary(
        provider_id=source.provider_id,
        name=source.name,
        url=source.url,
        status="healthy",
        http_status=http_status,
        latency_ms=_latency_ms(started_at),
        total_lines=len(entries),
        valid_entries=len(valid_entries),
        unique_entries=len(set(valid_entries)),
    )


def _looks_like_proxy(value: str) -> bool:
    if not _PROXY_LINE_RE.match(value):
        return False

    host_port = value.rsplit("@", 1)[-1].rsplit("://", 1)[-1]
    port_text = host_port.rsplit(":", 1)[-1]
    try:
        port = int(port_text)
    except ValueError:
        return False

    return 1 <= port <= 65535


def _error_summary(
    source: ProxySource,
    started_at: float,
    status: str,
    error: str,
    http_status: int | None = None,
) -> ProxySourceSummary:
    return ProxySourceSummary(
        provider_id=source.provider_id,
        name=source.name,
        url=source.url,
        status=status,
        http_status=http_status,
        latency_ms=_latency_ms(started_at),
        error=error,
    )


def _latency_ms(started_at: float) -> int:
    return round((time.perf_counter() - started_at) * 1000)


def _auth_headers(source: ProxySource) -> dict[str, str]:
    if source.auth_type == "bearer" and source.secret:
        return {"Authorization": f"Bearer {source.secret}"}

    if source.auth_type == "basic" and source.username and source.secret:
        token = b64encode(f"{source.username}:{source.secret}".encode("utf-8")).decode("ascii")
        return {"Authorization": f"Basic {token}"}

    if source.auth_type == "header" and source.auth_header_name and source.secret:
        return {source.auth_header_name: source.secret}

    return {}
