FROM node:22-bookworm-slim AS ui
WORKDIR /ui
COPY frontend/package*.json ./
RUN npm ci
COPY frontend ./
RUN npm run build
FROM maven:3.9-eclipse-temurin-21 AS api
WORKDIR /src
COPY backend ./
COPY --from=ui /ui/dist src/main/resources/static/
RUN mvn -B package
FROM eclipse-temurin:21-jre
WORKDIR /app
COPY --from=api /src/target/labsphere.jar .
USER 10001
EXPOSE 8080
ENTRYPOINT ["java","-jar","labsphere.jar"]
