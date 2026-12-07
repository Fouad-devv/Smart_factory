package ma.ensa.coldchain.odoosync.repository;

import ma.ensa.coldchain.odoosync.model.PendingOdooAction;
import ma.ensa.coldchain.odoosync.model.PendingOdooAction.Status;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.Instant;
import java.util.List;

@Repository
public interface PendingOdooActionRepository extends JpaRepository<PendingOdooAction, Long> {

    @Query("""
        SELECT a FROM PendingOdooAction a
        WHERE a.status = 'PENDING'
          AND a.nextRetryAt <= :now
        ORDER BY a.createdAt ASC
        """)
    List<PendingOdooAction> findPendingDue(@Param("now") Instant now);

    @org.springframework.data.jpa.repository.Modifying
    @Query(value="UPDATE excursion SET odoo_excursion_id=:odooId WHERE id=:excursionId", nativeQuery=true)
    void linkExcursion(@Param("excursionId") long excursionId, @Param("odooId") int odooId);

    List<PendingOdooAction> findByStatus(Status status);
}
