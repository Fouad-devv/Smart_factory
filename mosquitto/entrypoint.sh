#!/bin/sh
set -e

PASSWD_FILE=/mosquitto/config/passwd

echo "Generating MQTT password file..."

# Create empty file and add users with hashed passwords
mosquitto_passwd -c -b "$PASSWD_FILE" \
    "${MQTT_CORE_USER:-core}" "${MQTT_CORE_PASSWORD:-changeme}"

mosquitto_passwd -b "$PASSWD_FILE" \
    "${MQTT_SIMULATOR_USER:-simulator}" "${MQTT_SIMULATOR_PASSWORD:-changeme}"

echo "Password file generated for users: ${MQTT_CORE_USER:-core}, ${MQTT_SIMULATOR_USER:-simulator}"

# Hand off to the default mosquitto entrypoint
exec /docker-entrypoint.sh mosquitto -c /mosquitto/config/mosquitto.conf
