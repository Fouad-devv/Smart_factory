package ma.ensa.coldchain.core.controller;

import lombok.RequiredArgsConstructor;
import ma.ensa.coldchain.core.repository.SensorRepository;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequiredArgsConstructor
public class SimulatorInventoryController {
    private final SensorRepository sensors;

    @GetMapping("/internal/simulator/sensors")
    public List<SensorRepository.SimulatorProbe> sensors(@org.springframework.web.bind.annotation.RequestParam(defaultValue = "") List<String> seedSensors) {
        return sensors.simulatorInventory(seedSensors);
    }
}
