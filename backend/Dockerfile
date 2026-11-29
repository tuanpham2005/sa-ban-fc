FROM python:3.12-slim-bookworm
WORKDIR /app/backend
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 PIP_NO_CACHE_DIR=1
RUN apt-get update && apt-get install -y --no-install-recommends curl ca-certificates unixodbc \
    && curl -fsSLo /tmp/microsoft-odbc.deb https://packages.microsoft.com/config/debian/12/packages-microsoft-prod.deb \
    && dpkg -i /tmp/microsoft-odbc.deb && rm /tmp/microsoft-odbc.deb \
    && apt-get update && ACCEPT_EULA=Y apt-get install -y --no-install-recommends msodbcsql18 \
    && rm -rf /var/lib/apt/lists/*
COPY backend/requirements*.txt ./
RUN pip install -r requirements-mssql.txt
COPY backend/ .
COPY database/ /app/database/
RUN useradd --system --uid 10001 fc-tactics && mkdir -p /data && chown fc-tactics /data
USER fc-tactics
EXPOSE 8000
CMD ["sh", "-c", "if [ \"$APP_ENV\" = production ]; then alembic upgrade head && python -m app.seed || exit 1; fi; exec uvicorn app.main:app --host 0.0.0.0 --port 8000"]
