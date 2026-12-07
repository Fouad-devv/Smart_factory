package ma.ensa.coldchain.core.service;

import com.fasterxml.jackson.databind.JsonNode;

/** Common storage range for every product in a manifest. */
public record CargoRange(double low, double high) {
    public static CargoRange of(JsonNode cargo) {
        double low = Double.NEGATIVE_INFINITY;
        double high = Double.POSITIVE_INFINITY;
        for (var item : cargo) {
            low = Math.max(low, item.get("min_temp").asDouble());
            high = Math.min(high, item.get("max_temp").asDouble());
        }
        return new CargoRange(low, high);
    }
}
