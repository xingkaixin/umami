package cli

import (
	"bufio"
	"bytes"
	"context"
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/xingkaixin/umami/cli/internal/config"
	"github.com/zalando/go-keyring"
	"golang.org/x/oauth2"
)

func TestOAuthLoginRefreshAndLogout(t *testing.T) {
	keyring.MockInit()
	path := filepath.Join(t.TempDir(), "config.json")
	t.Setenv("UMAMI_CONFIG", path)
	t.Setenv("UMAMI_TOKEN", "")
	t.Setenv("UMAMI_URL", "")
	ctx, cancel := context.WithTimeout(t.Context(), 10*time.Second)
	defer cancel()

	challenge := make(chan string, 1)
	revoked := make(chan bool, 1)
	mux := http.NewServeMux()
	mux.HandleFunc("POST /oauth/register", func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(http.StatusCreated)
		io.WriteString(w, `{"client_id":"test-cli"}`)
	})
	mux.HandleFunc("POST /oauth/token", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		switch r.FormValue("grant_type") {
		case "authorization_code":
			if r.FormValue("code") != "test-code" || oauth2.S256ChallengeFromVerifier(r.FormValue("code_verifier")) != <-challenge {
				t.Error("incorrect PKCE exchange")
			}
			io.WriteString(w, `{"access_token":"first-access","refresh_token":"first-refresh","expires_in":1}`)
		case "refresh_token":
			if r.FormValue("refresh_token") != "first-refresh" {
				t.Error("wrong refresh token")
			}
			io.WriteString(w, `{"access_token":"second-access","refresh_token":"second-refresh","expires_in":3600}`)
		default:
			revoked <- r.FormValue("token") == "second-refresh" && r.FormValue("token_type_hint") == "refresh_token"
		}
	})
	mux.HandleFunc("POST /api/auth/verify", func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("Authorization") != "Bearer first-access" {
			t.Error("expected initial access token")
		}
		io.WriteString(w, `{"username":"alice","role":"user"}`)
	})
	mux.HandleFunc("GET /api/websites", func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("Authorization") != "Bearer second-access" {
			t.Error("expected refreshed access token")
		}
		io.WriteString(w, `{"data":[],"count":0}`)
	})
	server := httptest.NewServer(mux)
	defer server.Close()

	reader, writer := io.Pipe()
	defer reader.Close()
	var stdout bytes.Buffer
	done := make(chan int, 1)
	go func() {
		defer writer.Close()
		done <- Run(ctx, []string{"auth", "login", "--url", server.URL, "--oauth", "--no-browser", "--json"}, nil, &stdout, writer, "test")
	}()
	scanner := bufio.NewScanner(reader)
	for scanner.Scan() {
		if !strings.HasPrefix(scanner.Text(), server.URL+"/oauth/authorize?") {
			continue
		}
		u, err := url.Parse(scanner.Text())
		if err != nil {
			t.Fatal(err)
		}
		q := u.Query()
		if q.Get("resource") != server.URL+"/api" || q.Get("code_challenge_method") != "S256" || q.Get("state") == "" {
			t.Fatal("missing audience, state or PKCE")
		}
		challenge <- q.Get("code_challenge")
		callback := url.Values{"state": {q.Get("state")}, "iss": {server.URL}, "code": {"test-code"}}
		resp, err := http.Get(q.Get("redirect_uri") + "?" + callback.Encode())
		if err != nil {
			t.Fatal(err)
		}
		resp.Body.Close()
		if resp.StatusCode != http.StatusOK {
			t.Fatalf("callback: %d", resp.StatusCode)
		}
	}
	if <-done != 0 || !json.Valid(stdout.Bytes()) {
		t.Fatal("login failed")
	}
	raw, err := os.ReadFile(path)
	if err != nil {
		t.Fatal(err)
	}
	for _, output := range []string{string(raw), stdout.String()} {
		if strings.Contains(output, "first-access") || strings.Contains(output, "first-refresh") {
			t.Fatal("OAuth credentials in config or output")
		}
	}
	cfg, _, err := config.Resolve("https://other.example.com", "", "")
	if err != nil || cfg.Configured() {
		t.Fatal("OAuth credentials followed a server override")
	}
	cfg, _, err = config.Resolve("", "umk_override", "")
	if err != nil || cfg.OAuthClientID != "" || cfg.Token != "umk_override" {
		t.Fatal("explicit token did not take precedence")
	}
	for _, args := range [][]string{{"websites"}, {"auth", "logout"}} {
		if Run(ctx, args, nil, io.Discard, io.Discard, "test") != 0 {
			t.Fatalf("%v failed", args)
		}
	}
	if len(revoked) == 0 || !<-revoked {
		t.Fatal("logout did not revoke the rotated refresh token")
	}
	if _, err := os.Stat(path); !os.IsNotExist(err) {
		t.Fatal("logout left a saved session")
	}
}
