from argparse import ArgumentParser
from getpass import getpass

from sqlalchemy import select

from app.api.auth import PASSWORDS
from app.core.config import Settings
from app.core.db import make_session_factory
from app.models import User
from app.providers.catalog import seed_catalog
from app.schemas import Register


def main():
    parser = ArgumentParser(description='Seed FC Tactics AI after running Alembic.')
    parser.add_argument('--demo', action='store_true', help='Include visibly labeled demo cards and coaches.')
    parser.add_argument('--admin-email', help='Create a new administrator interactively.')
    args = parser.parse_args()
    settings = Settings.from_env()
    with make_session_factory(settings.database_url)() as db:
        seed_catalog(db, args.demo or settings.seed_demo)
        if args.admin_email:
            payload = Register(
                email=args.admin_email,
                display_name='Quản trị FC Tactics AI',
                password=getpass('Mật khẩu quản trị: '),
            )
            if db.scalar(select(User.id).where(User.email == payload.email)):
                parser.error('Email đã tồn tại. Lệnh này chỉ tạo tài khoản mới.')
            db.add(
                User(
                    email=payload.email,
                    display_name=payload.display_name,
                    password_hash=PASSWORDS.hash(payload.password),
                    role_name='admin',
                )
            )
            db.commit()


if __name__ == '__main__':
    main()
