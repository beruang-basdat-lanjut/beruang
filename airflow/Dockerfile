FROM apache/airflow:3.0.2-python3.12

COPY requirements.txt /tmp/requirements.txt
RUN pip install --no-cache-dir -r /tmp/requirements.txt

COPY --chmod=755 entrypoint.sh /opt/beruang-entrypoint.sh

# Pre-create the state dir so a fresh named volume inherits airflow ownership.
USER root
RUN mkdir -p /opt/airflow/state && chown -R airflow:0 /opt/airflow/state
USER airflow

ENV AIRFLOW_HOME=/opt/airflow \
    AIRFLOW__CORE__SIMPLE_AUTH_MANAGER_PASSWORDS_FILE=/opt/airflow/state/passwords.json \
    AIRFLOW__DATABASE__SQL_ALCHEMY_CONN=sqlite:////opt/airflow/state/airflow.db

ENTRYPOINT ["/opt/beruang-entrypoint.sh"]
