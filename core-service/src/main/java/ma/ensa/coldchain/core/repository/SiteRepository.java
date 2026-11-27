package ma.ensa.coldchain.core.repository;

import ma.ensa.coldchain.core.model.Site;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Optional;

@Repository
public interface SiteRepository extends JpaRepository<Site, Long> {

    Optional<Site> findByCode(String code);
}
