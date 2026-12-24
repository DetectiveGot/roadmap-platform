package httpserver

import (
	"bufio"
	"bytes"
	"encoding/json"
	"fmt"
	"log"
	"net"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync/atomic"
	"testing"
	"time"

	"github.com/gofiber/fiber/v3"
	"github.com/jackc/pgx/v5/pgconn"
)

type problem struct {
	Code    string `json:"code"`
	Message string `json:"message"`
}

func TestOversizedRequestReturnsJSON(t *testing.T) {
	const trustedOrigin = "http://localhost:3000"
	app := New(trustedOrigin)
	var reached atomic.Bool
	app.Put("/api/v1/topics/:topic_id/note", func(c fiber.Ctx) error {
		reached.Store(true)
		return c.SendStatus(fiber.StatusOK)
	})
	listener, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	defer listener.Close()
	go func() { _ = app.Listener(listener, fiber.ListenConfig{DisableStartupMessage: true}) }()
	defer app.ShutdownWithTimeout(5 * time.Second)
	addr := listener.Addr().String()
	for _, origin := range []string{trustedOrigin, "https://untrusted.example"} {
		t.Run(origin, func(t *testing.T) {
			conn, err := net.DialTimeout("tcp", addr, 3*time.Second)
			if err != nil {
				t.Fatal(err)
			}
			defer conn.Close()
			if err := conn.SetDeadline(time.Now().Add(5 * time.Second)); err != nil {
				t.Fatal(err)
			}
			// The production server rejects the declared body size before
			// routing. Expect avoids sending a multi-megabyte request.
			_, err = fmt.Fprintf(conn, "PUT /api/v1/topics/test/note HTTP/1.1\r\nHost: %s\r\nOrigin: %s\r\nContent-Type: application/json\r\nContent-Length: %d\r\nExpect: 100-continue\r\nConnection: close\r\n\r\n", addr, origin, fiber.DefaultBodyLimit+1)
			if err != nil {
				t.Fatal(err)
			}
			resp, err := http.ReadResponse(bufio.NewReader(conn), nil)
			if err != nil {
				t.Fatal(err)
			}
			defer resp.Body.Close()
			var body problem
			if resp.StatusCode != http.StatusRequestEntityTooLarge || !strings.HasPrefix(resp.Header.Get("Content-Type"), "application/json") || json.NewDecoder(resp.Body).Decode(&body) != nil || body.Code != "PAYLOAD_TOO_LARGE" || body.Message == "" {
				t.Fatalf("expected structured JSON 413, got status %d", resp.StatusCode)
			}
			if origin == trustedOrigin {
				if resp.Header.Get("Access-Control-Allow-Origin") != trustedOrigin || resp.Header.Get("Access-Control-Allow-Credentials") != "true" {
					t.Fatal("trusted frontend must be able to read the error")
				}
			} else if resp.Header.Get("Access-Control-Allow-Origin") != "" || resp.Header.Get("Access-Control-Allow-Credentials") != "" {
				t.Fatal("413 response exposed CORS to untrusted origin")
			}
		})
	}
	if reached.Load() {
		t.Fatal("oversized request reached a route handler")
	}
}

func TestUnexpectedFrameworkErrorIsLoggedSafely(t *testing.T) {
	var logs bytes.Buffer
	previous := log.Writer()
	log.SetOutput(&logs)
	t.Cleanup(func() { log.SetOutput(previous) })
	const marker = "synthetic-private-data"
	app := New("http://localhost:3000")
	app.Get("/api/v1/topics/:topic_id", func(c fiber.Ctx) error {
		return fmt.Errorf("%s: %w", marker, &pgconn.PgError{Code: "22008", Message: marker, Detail: marker})
	})
	req := httptest.NewRequest(http.MethodGet, "/api/v1/topics/"+marker+"?token="+marker, nil)
	req.Header.Set("Authorization", marker)
	req.Header.Set("Cookie", "access_token="+marker)
	resp, err := app.Test(req)
	if err != nil {
		t.Fatal(err)
	}
	defer resp.Body.Close()
	var body problem
	if resp.StatusCode != 500 || json.NewDecoder(resp.Body).Decode(&body) != nil || body.Code != "INTERNAL_ERROR" || strings.Contains(body.Message, marker) {
		t.Fatal("unexpected errors must return generic JSON")
	}
	if strings.Contains(logs.String(), marker) || !strings.Contains(logs.String(), "route=\"/api/v1/topics/:topic_id\"") || !strings.Contains(logs.String(), "sqlstate=22008") {
		t.Fatal("log should include only safe route and error details")
	}
}
