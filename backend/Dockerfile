# Build context: project root (parent of backend/)
FROM python:3.12-slim

WORKDIR /app

# Install system dependencies (postgres client for backup/restore)
RUN apt-get update && apt-get install -y postgresql-client && rm -rf /var/lib/apt/lists/*

# Install python dependencies
COPY backend/requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Copy application code (preserves backend package structure)
COPY backend/ ./backend/

# Create data directory for SQLite persistence
RUN mkdir -p /app/data

EXPOSE 8005

CMD ["uvicorn", "backend.main:app", "--host", "0.0.0.0", "--port", "8005"]
