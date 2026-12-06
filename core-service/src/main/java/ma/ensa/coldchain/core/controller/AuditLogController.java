package ma.ensa.coldchain.core.controller;

import lombok.RequiredArgsConstructor;
import ma.ensa.coldchain.core.model.AuditLog;
import ma.ensa.coldchain.core.repository.AuditLogRepository;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/v1/audit")
@RequiredArgsConstructor
public class AuditLogController {

    private final AuditLogRepository repository;

    @GetMapping
    public ResponseEntity<List<AuditLog>> getAuditLog(
            @RequestParam(defaultValue = "0")   int page,
            @RequestParam(defaultValue = "100") int size) {
        return ResponseEntity.ok(
            repository.findAllByOrderByCreatedAtDesc(PageRequest.of(page, size)).getContent()
        );
    }
}
