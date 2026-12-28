FROM golang:1.27-alpine AS build
WORKDIR /app

COPY go.mod go.sum ./
RUN go mod download

COPY . .
RUN CGO_ENABLED=0 go build -o /api ./cmd/api

FROM golang:1.27-alpine AS goose
RUN CGO_ENABLED=0 go install -tags 'no_clickhouse no_libsql no_mssql no_mysql no_sqlite3 no_vertica no_ydb' github.com/pressly/goose/v3/cmd/goose@v3.30.2

FROM alpine:3.22 AS migrate
COPY --from=goose /go/bin/goose /goose
COPY migrations /migrations
CMD ["/goose", "-env", "none", "-dir", "/migrations", "up"]

FROM alpine:3.22
COPY --from=build /api /api

EXPOSE 8082

CMD ["/api"]