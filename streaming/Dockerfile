FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

WORKDIR /opt/beruang
COPY requirements.txt streaming/requirements.txt
RUN pip install --no-cache-dir -r streaming/requirements.txt

COPY . streaming/

CMD ["python", "-m", "streaming.consumer.main"]
