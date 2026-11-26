package ma.ensa.coldchain.odoosync;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.scheduling.annotation.EnableScheduling;

@SpringBootApplication
@EnableScheduling
public class OdooSyncApplication {

    public static void main(String[] args) {
        SpringApplication.run(OdooSyncApplication.class, args);
    }
}
