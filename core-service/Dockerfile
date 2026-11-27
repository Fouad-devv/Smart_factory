FROM eclipse-temurin:21-jre
WORKDIR /app
COPY target/core-service-*.jar app.jar
ENTRYPOINT ["java", "-jar", "app.jar"]
