# One container for the whole site: the Angular pages are built and served by the Spring Boot backend.

# 1. website pages
FROM node:20-alpine AS web
WORKDIR /web
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY frontend/ ./
RUN npx ng build

# 2. backend, with the pages inside it
FROM maven:3.9-eclipse-temurin-21 AS api
WORKDIR /api
COPY backend/pom.xml ./
RUN mvn -q -B dependency:go-offline
COPY backend/src ./src
COPY --from=web /web/dist/grammind/browser ./src/main/resources/static
RUN mvn -q -B package -DskipTests

# 3. what runs
FROM eclipse-temurin:21-jre
WORKDIR /app
COPY --from=api /api/target/grammind-backend-1.0.0.jar app.jar
COPY backend/census-data ./census-data
COPY backend/pincode-data ./pincode-data
# small free servers have 512 MB of memory
ENV JAVA_OPTS="-Xmx300m -Xss512k -XX:+UseSerialGC -XX:MaxMetaspaceSize=160m"
EXPOSE 8080
CMD ["sh", "-c", "exec java $JAVA_OPTS -jar app.jar"]
