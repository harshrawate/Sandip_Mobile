FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
WORKDIR /app

COPY pyproject.toml requirements.lock ./
COPY app ./app
# requirements.lock pins every runtime dependency (see README "Dependency pins").
RUN pip install --no-cache-dir -c requirements.lock .

COPY alembic.ini ./
COPY alembic ./alembic
COPY scripts ./scripts

RUN useradd --system --uid 1000 app && mkdir -p /data/uploads && chown -R app /data /app
USER app
EXPOSE 8000

# Trust X-Forwarded-For only from the compose network (docker-compose.yml pins this subnet),
# never from arbitrary peers. uvicorn reads FORWARDED_ALLOW_IPS (comma-separated IPs or CIDRs).
ENV FORWARDED_ALLOW_IPS=172.28.0.0/16

# Migrations run first; uvicorn trusts nginx's forwarded headers.
CMD ["sh", "-c", "alembic upgrade head && exec uvicorn app.main:app --host 0.0.0.0 --port 8000 --proxy-headers"]
