package ma.ensa.coldchain.core.service;

import java.time.Duration;
import java.time.Instant;
import ma.ensa.coldchain.core.model.Sensor;

/** Sensor time measures exposure. Receipt time also detects silence when all transmitters stop. */
final class SensorReliability {
    static final Duration SILENCE = Duration.ofMinutes(5);
    private static final double JUMP_C = 4.0;
    private static final double CONFIRMATION_C = 1.0;

    enum Result { ACCEPT, DUPLICATE_OR_LATE, SUSPECT, FAULT }

    static Result observe(Sensor sensor, Instant time, Instant receipt, double raw, double humidity, boolean fault) {
        Instant previousEvent = sensor.getLastEvent();
        if (previousEvent != null && !time.isAfter(previousEvent)) return Result.DUPLICATE_OR_LATE;
        sensor.setLastEvent(time);
        sensor.setReceivedAt(receipt);
        Instant accepted = sensor.getAcceptedAt();
        boolean gap = accepted == null || !time.isBefore(accepted.plus(SILENCE));
        if (gap) {
            sensor.clearBreach();
            sensor.setCandidateTemp(null);
        }

        double value = raw + sensor.getCalibrationOffset();
        if (fault || !Double.isFinite(value) || value < -80 || value > 80 ||
                !Double.isFinite(humidity) || humidity < 0 || humidity > 100) {
            invalidate(sensor, "FAULTY");
            return Result.FAULT;
        }

        if (!gap) {
            double minutes = Duration.between(accepted, time).toMillis() / 60000.0;
            boolean jumped = Math.abs(value - sensor.getLastTemp()) >= JUMP_C * Math.max(1.0, minutes);
            Double candidate = sensor.getCandidateTemp();
            if (jumped && (candidate == null || Math.abs(value - candidate) > CONFIRMATION_C)) {
                // An isolated spike never enters history or starts an excursion. A second
                // consistent sample can establish that a large real change actually occurred.
                if (candidate != null) invalidate(sensor, "FAULTY");
                sensor.setCandidateTemp(value);
                return candidate == null ? Result.SUSPECT : Result.FAULT;
            }
        }
        sensor.setCandidateTemp(null);
        sensor.setHealth("VALID");
        sensor.setAcceptedAt(time);
        sensor.setLastTemp(value);
        sensor.setLastHumidity(humidity);
        return Result.ACCEPT;
    }

    static void invalidate(Sensor sensor, String health) {
        sensor.setHealth(health);
        sensor.setCandidateTemp(null);
        sensor.clearBreach();
    }

    private SensorReliability() {}
}
