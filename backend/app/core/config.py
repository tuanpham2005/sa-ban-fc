import os
import secrets
from dataclasses import dataclass, field
from pathlib import Path

from dotenv import load_dotenv

ROOT = Path(__file__).resolve().parents[3]


@dataclass(frozen=True)
class Settings:
    database_url: str = 'sqlite:///./fc_tactics.sqlite3'
    jwt_secret: str = field(default_factory=lambda: secrets.token_urlsafe(48))
    jwt_minutes: int = 180
    production: bool = False
    seed_demo: bool = True
    openai_key: str = ''
    openai_model: str = 'gpt-4.1-mini'
    allowed_origins: tuple[str, ...] = ('http://localhost:5173', 'http://127.0.0.1:5173')

    @classmethod
    def from_env(cls) -> 'Settings':
        load_dotenv(ROOT / '.env')
        production = os.getenv('APP_ENV', 'development') == 'production'
        database_url = os.getenv('DATABASE_URL') or 'sqlite:///./fc_tactics.sqlite3'
        secret = os.getenv('JWT_SECRET', '')
        if production and (len(secret) < 32 or not database_url.startswith('mssql+pyodbc:')):
            raise RuntimeError(
                'Production requires an mssql+pyodbc DATABASE_URL and JWT_SECRET of at least 32 characters.'
            )
        token_minutes = int(os.getenv('JWT_MINUTES', '180'))
        if not 1 <= token_minutes <= 1440:
            raise RuntimeError('JWT_MINUTES must be between 1 and 1440.')
        defaults = '' if production else 'http://localhost:5173,http://127.0.0.1:5173'
        origins = tuple(
            origin.strip().rstrip('/')
            for origin in os.getenv('ALLOWED_ORIGINS', defaults).split(',')
            if origin.strip()
        )
        if production and any(not origin.startswith('https://') for origin in origins):
            raise RuntimeError('Production ALLOWED_ORIGINS must use HTTPS.')
        return cls(
            database_url,
            secret or secrets.token_urlsafe(48),
            token_minutes,
            production,
            os.getenv('SEED_DEMO', str(not production)).lower() == 'true',
            os.getenv('OPENAI_API_KEY', ''),
            os.getenv('OPENAI_MODEL', 'gpt-4.1-mini'),
            origins,
        )
