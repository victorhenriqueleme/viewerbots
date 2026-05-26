from __future__ import annotations

import os
import sqlite3
from collections.abc import Iterable
from typing import Any

from werkzeug.security import generate_password_hash

from .config import Settings


def connect(database_path: str) -> sqlite3.Connection:
    connection = sqlite3.connect(database_path)
    connection.row_factory = sqlite3.Row
    return connection


def initialize_database(settings: Settings) -> None:
    database_dir = os.path.dirname(settings.database_path)
    if database_dir:
        os.makedirs(database_dir, exist_ok=True)

    with connect(settings.database_path) as connection:
        connection.executescript(
            """
            CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                username TEXT NOT NULL UNIQUE,
                email TEXT NOT NULL,
                twitch_username TEXT NOT NULL,
                password_hash TEXT NOT NULL,
                role TEXT NOT NULL DEFAULT 'user',
                created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
                updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
            );

            CREATE TABLE IF NOT EXISTS app_settings (
                key TEXT PRIMARY KEY,
                value TEXT NOT NULL,
                updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
            );

            CREATE TABLE IF NOT EXISTS proxy_providers (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                owner_user_id INTEGER,
                name TEXT NOT NULL UNIQUE,
                url TEXT NOT NULL,
                auth_type TEXT NOT NULL DEFAULT 'none',
                auth_header_name TEXT NOT NULL DEFAULT '',
                username TEXT NOT NULL DEFAULT '',
                secret TEXT NOT NULL DEFAULT '',
                enabled INTEGER NOT NULL DEFAULT 1,
                timeout_seconds REAL NOT NULL DEFAULT 8,
                created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
                updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
            );
            """
        )
        _ensure_proxy_provider_columns(connection)
        _ensure_user(
            connection,
            username=settings.admin_username,
            email=settings.admin_email,
            twitch_username=settings.admin_twitch_username,
            password=settings.admin_password,
            role="admin",
        )
        _ensure_user(
            connection,
            username="demo",
            email="demo@example.com",
            twitch_username="twitch",
            password="Demo123!",
            role="user",
        )
        _ensure_setting(connection, "proxy_source_urls", settings.proxy_source_urls)
        _ensure_setting(
            connection,
            "proxy_source_timeout_seconds",
            str(settings.proxy_source_timeout_seconds),
        )
        _migrate_legacy_proxy_sources(connection, settings.proxy_source_timeout_seconds)


def _ensure_user(
    connection: sqlite3.Connection,
    *,
    username: str,
    email: str,
    twitch_username: str,
    password: str,
    role: str,
) -> None:
    existing = connection.execute(
        "SELECT id FROM users WHERE username = ?",
        (username,),
    ).fetchone()
    if existing:
        connection.execute(
            """
            UPDATE users
            SET email = ?, twitch_username = ?, role = ?, updated_at = CURRENT_TIMESTAMP
            WHERE username = ?
            """,
            (email, twitch_username, role, username),
        )
        return

    connection.execute(
        """
        INSERT INTO users (username, email, twitch_username, password_hash, role)
        VALUES (?, ?, ?, ?, ?)
        """,
        (username, email, twitch_username, generate_password_hash(password), role),
    )


def _ensure_setting(connection: sqlite3.Connection, key: str, value: str) -> None:
    connection.execute(
        """
        INSERT OR IGNORE INTO app_settings (key, value)
        VALUES (?, ?)
        """,
        (key, value),
    )


def get_user_by_username(database_path: str, username: str) -> dict[str, Any] | None:
    with connect(database_path) as connection:
        row = connection.execute(
            "SELECT * FROM users WHERE username = ?",
            (username,),
        ).fetchone()
    return dict(row) if row else None


def create_user(
    database_path: str,
    *,
    username: str,
    email: str,
    twitch_username: str,
    password: str,
    role: str = "user",
) -> None:
    with connect(database_path) as connection:
        connection.execute(
            """
            INSERT INTO users (username, email, twitch_username, password_hash, role)
            VALUES (?, ?, ?, ?, ?)
            """,
            (
                username,
                email,
                twitch_username,
                generate_password_hash(password),
                role,
            ),
        )


def list_users(database_path: str) -> list[dict[str, Any]]:
    with connect(database_path) as connection:
        rows = connection.execute(
            """
            SELECT id, username, email, twitch_username, role, created_at, updated_at
            FROM users
            ORDER BY id ASC
            """
        ).fetchall()
    return [dict(row) for row in rows]


def get_settings_map(database_path: str, keys: Iterable[str]) -> dict[str, str]:
    keys = list(keys)
    if not keys:
        return {}

    placeholders = ",".join("?" for _ in keys)
    with connect(database_path) as connection:
        rows = connection.execute(
            f"SELECT key, value FROM app_settings WHERE key IN ({placeholders})",
            keys,
        ).fetchall()
    return {row["key"]: row["value"] for row in rows}


def upsert_settings(database_path: str, values: dict[str, str]) -> None:
    with connect(database_path) as connection:
        connection.executemany(
            """
            INSERT INTO app_settings (key, value, updated_at)
            VALUES (?, ?, CURRENT_TIMESTAMP)
            ON CONFLICT(key) DO UPDATE SET
                value = excluded.value,
                updated_at = CURRENT_TIMESTAMP
            """,
            values.items(),
        )


def _migrate_legacy_proxy_sources(connection: sqlite3.Connection, timeout_seconds: float) -> None:
    existing_count = connection.execute("SELECT COUNT(*) FROM proxy_providers").fetchone()[0]
    if existing_count:
        return

    legacy_sources = connection.execute(
        "SELECT value FROM app_settings WHERE key = 'proxy_source_urls'"
    ).fetchone()
    if not legacy_sources or not legacy_sources["value"].strip():
        return

    normalized_sources = legacy_sources["value"].replace("\n", ",").replace("\r", ",")
    for index, item in enumerate(normalized_sources.split(","), start=1):
        source = item.strip()
        if not source:
            continue

        if "=" in source:
            name, url = source.split("=", 1)
            name = name.strip() or f"source-{index}"
            url = url.strip()
        else:
            name = f"source-{index}"
            url = source

        connection.execute(
            """
            INSERT OR IGNORE INTO proxy_providers
                (owner_user_id, name, url, auth_type, enabled, timeout_seconds)
            VALUES (NULL, ?, ?, 'none', 1, ?)
            """,
            (name, url, timeout_seconds),
        )


def _ensure_proxy_provider_columns(connection: sqlite3.Connection) -> None:
    columns = {
        row["name"]
        for row in connection.execute("PRAGMA table_info(proxy_providers)").fetchall()
    }
    if "owner_user_id" not in columns:
        connection.execute("ALTER TABLE proxy_providers ADD COLUMN owner_user_id INTEGER")


def list_proxy_providers(
    database_path: str,
    enabled_only: bool = False,
    owner_user_id: int | None | str = "all",
    include_global: bool = False,
) -> list[dict[str, Any]]:
    query = "SELECT * FROM proxy_providers"
    conditions: list[str] = []
    params: list[Any] = []

    if enabled_only:
        conditions.append("enabled = 1")

    if owner_user_id != "all":
        if include_global:
            conditions.append("(owner_user_id IS NULL OR owner_user_id = ?)")
            params.append(owner_user_id)
        elif owner_user_id is None:
            conditions.append("owner_user_id IS NULL")
        else:
            conditions.append("owner_user_id = ?")
            params.append(owner_user_id)

    if conditions:
        query += " WHERE " + " AND ".join(conditions)

    query += " ORDER BY id ASC"

    with connect(database_path) as connection:
        rows = connection.execute(query, tuple(params)).fetchall()
    return [dict(row) for row in rows]


def create_proxy_provider(database_path: str, values: dict[str, Any]) -> None:
    with connect(database_path) as connection:
        connection.execute(
            """
            INSERT INTO proxy_providers
                (owner_user_id, name, url, auth_type, auth_header_name, username, secret, enabled, timeout_seconds)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                values.get("owner_user_id"),
                values["name"],
                values["url"],
                values["auth_type"],
                values.get("auth_header_name", ""),
                values.get("username", ""),
                values.get("secret", ""),
                1 if values.get("enabled", True) else 0,
                values.get("timeout_seconds", 8.0),
            ),
        )


def update_proxy_provider(database_path: str, provider_id: int, values: dict[str, Any]) -> bool:
    current = get_proxy_provider(database_path, provider_id)
    if not current:
        return False

    secret = current["secret"] if values.get("secret") is None else values.get("secret", "")
    with connect(database_path) as connection:
        connection.execute(
            """
            UPDATE proxy_providers
            SET name = ?,
                url = ?,
                auth_type = ?,
                auth_header_name = ?,
                username = ?,
                secret = ?,
                enabled = ?,
                timeout_seconds = ?,
                updated_at = CURRENT_TIMESTAMP
            WHERE id = ?
            """,
            (
                values["name"],
                values["url"],
                values["auth_type"],
                values.get("auth_header_name", ""),
                values.get("username", ""),
                secret,
                1 if values.get("enabled", True) else 0,
                values.get("timeout_seconds", 8.0),
                provider_id,
            ),
        )
    return True


def get_proxy_provider(database_path: str, provider_id: int) -> dict[str, Any] | None:
    with connect(database_path) as connection:
        row = connection.execute(
            "SELECT * FROM proxy_providers WHERE id = ?",
            (provider_id,),
        ).fetchone()
    return dict(row) if row else None


def user_owns_proxy_provider(database_path: str, provider_id: int, owner_user_id: int) -> bool:
    provider = get_proxy_provider(database_path, provider_id)
    return bool(provider and provider.get("owner_user_id") == owner_user_id)


def delete_proxy_provider(database_path: str, provider_id: int) -> bool:
    with connect(database_path) as connection:
        cursor = connection.execute(
            "DELETE FROM proxy_providers WHERE id = ?",
            (provider_id,),
        )
        return cursor.rowcount > 0
