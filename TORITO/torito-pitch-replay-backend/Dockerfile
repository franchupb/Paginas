FROM python:3.12-slim
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 PITCH_REPLAY_CACHE=/tmp/pitch-replay-cache
RUN apt-get update && apt-get install -y --no-install-recommends git ffmpeg libglib2.0-0 libgl1 && rm -rf /var/lib/apt/lists/*
WORKDIR /opt/pitch-replay
RUN git clone --depth 1 https://github.com/Sujar-Henry/pitch-replay.git . && pip install --no-cache-dir -e '.[extract]'
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY main.py .
ENV PORT=8080 MAX_VIDEO_SECONDS=7200
CMD ["sh", "-c", "uvicorn main:app --host 0.0.0.0 --port ${PORT}"]
