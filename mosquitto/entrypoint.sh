#!/bin/sh
set -e

PASSWD_FILE=/mosquitto/config/passwd

echo "Generating MQTT password file..."

# Remove stale passwd file so mosquitto_passwd -c can recreate it cleanly
rm -f "$PASSWD_FILE"

# Create empty file and add users with hashed passwords
mosquitto_passwd -c -b "$PASSWD_FILE" \
    "${MQTT_CORE_USER:-core}" "${MQTT_CORE_PASSWORD:-changeme}"

mosquitto_passwd -b "$PASSWD_FILE" \
    "${MQTT_SIMULATOR_USER:-simulator}" "${MQTT_SIMULATOR_PASSWORD:-changeme}"

chmod 644 "$PASSWD_FILE"
echo "Password file generated for users: ${MQTT_CORE_USER:-core}, ${MQTT_SIMULATOR_USER:-simulator}"

# Hand off to the default mosquitto entrypoint
exec /docker-entrypoint.sh mosquitto -c /mosquitto/config/mosquitto.conf
