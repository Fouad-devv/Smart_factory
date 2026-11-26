FROM eclipse-mosquitto:2

# entrypoint generates /mosquitto/config/passwd from env vars at container start
COPY entrypoint.sh /entrypoint.sh
RUN chmod +x /entrypoint.sh

ENTRYPOINT ["/entrypoint.sh"]
