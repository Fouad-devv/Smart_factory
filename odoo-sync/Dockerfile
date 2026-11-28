# ── Build stage ──────────────────────────────────────────────
FROM maven:3.9-eclipse-temurin-21-alpine AS build
WORKDIR /app
COPY pom.xml .
COPY src ./src
RUN mvn package -DskipTests -q

# ── Runtime stage ─────────────────────────────────────────────
FROM eclipse-temurin:21-jre-alpine
WORKDIR /app
COPY --from=build /app/target/*.jar app.jar

RUN addgroup -S coldchain && adduser -S odoosync -G coldchain
USER odoosync

EXPOSE 8082
ENTRYPOINT ["java", "-jar", "app.jar"]
