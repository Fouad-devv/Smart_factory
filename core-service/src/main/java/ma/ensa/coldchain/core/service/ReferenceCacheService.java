package ma.ensa.coldchain.core.service;

import org.springframework.stereotype.Service;

import java.util.List;
import java.util.Map;
import java.util.Optional;

@Service
public class ReferenceCacheService {

    private volatile List<Map<String, Object>> thresholds = List.of();
    private volatile List<Map<String, Object>> lots = List.of();
    private volatile List<Map<String, Object>> locations = List.of();

    public void updateThresholds(List<Map<String, Object>> data) {
        this.thresholds = data;
    }

    public void updateLots(List<Map<String, Object>> data) {
        this.lots = data;
    }

    public void updateLocations(List<Map<String, Object>> data) {
        this.locations = data;
    }

    public List<Map<String, Object>> getThresholds() {
        return thresholds;
    }

    public List<Map<String, Object>> getLots() {
        return lots;
    }

    public List<Map<String, Object>> getLocations() {
        return locations;
    }

    public Optional<Map<String, Object>> findThresholdByProductId(Long productId) {
        return thresholds.stream()
                .filter(t -> {
                    Object pid = t.get("product_id");
                    if (pid == null) return false;
                    return productId.equals(((Number) pid).longValue());
                })
                .findFirst();
    }
}
