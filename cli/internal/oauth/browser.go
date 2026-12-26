package oauth

import (
	"bytes"
	"context"
	"crypto/rand"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net"
	"net/http"
	"net/url"
	"os/exec"
	"runtime"
	"time"

	"golang.org/x/oauth2"
)

func Login(ctx context.Context, base string, noBrowser bool, stderr io.Writer) (string, *oauth2.Token, error) {
	u, err := url.Parse(base)
	if err != nil || u.Hostname() == "" || u.User != nil || u.Path != "" || u.RawQuery != "" || u.Fragment != "" {
		return "", nil, errors.New("OAuth requires the Umami origin, e.g. https://umami.example.com")
	}
	local := u.Hostname() == "localhost" || net.ParseIP(u.Hostname()).IsLoopback()
	if u.Scheme != "https" && !(u.Scheme == "http" && local) {
		return "", nil, errors.New("OAuth requires HTTPS except on localhost")
	}

	listener, err := net.Listen("tcp4", "127.0.0.1:0")
	if err != nil {
		return "", nil, fmt.Errorf("listen for browser callback: %w", err)
	}
	defer listener.Close()
	redirect := "http://" + listener.Addr().String() + "/callback"
	id, err := register(ctx, base, redirect)
	if err != nil {
		return "", nil, err
	}
	cfg := clientConfig(base, id)
	cfg.RedirectURL = redirect
	state, verifier := rand.Text(), oauth2.GenerateVerifier()
	resource := oauth2.SetAuthURLParam("resource", base+"/api")
	authURL := cfg.AuthCodeURL(state, oauth2.S256ChallengeOption(verifier), resource)
	code, err := authorize(ctx, listener, base, state, authURL, noBrowser, stderr)
	if err != nil {
		return "", nil, err
	}
	token, err := cfg.Exchange(withClient(ctx), code, oauth2.VerifierOption(verifier), resource)
	if err != nil || token.RefreshToken == "" {
		return "", nil, errors.New("OAuth exchange failed, restart login")
	}
	return id, token, nil
}

func register(ctx context.Context, base, redirect string) (string, error) {
	body, err := json.Marshal(map[string]any{
		"client_name":                "Umami CLI",
		"redirect_uris":              []string{redirect},
		"grant_types":                []string{"authorization_code", "refresh_token"},
		"response_types":             []string{"code"},
		"token_endpoint_auth_method": "none",
	})
	if err != nil {
		return "", err
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, base+"/oauth/register", bytes.NewReader(body))
	if err != nil {
		return "", err
	}
	req.Header.Set("Content-Type", "application/json")
	resp, err := httpClient.Do(req)
	if err != nil {
		return "", fmt.Errorf("register Umami CLI: %w", err)
	}
	defer resp.Body.Close()
	var client struct {
		ID string `json:"client_id"`
	}
	if resp.StatusCode/100 != 2 || json.NewDecoder(resp.Body).Decode(&client) != nil || client.ID == "" {
		return "", fmt.Errorf("OAuth client registration failed (HTTP %d), check server support", resp.StatusCode)
	}
	return client.ID, nil
}

func authorize(ctx context.Context, listener net.Listener, issuer, state, authURL string, noBrowser bool, stderr io.Writer) (string, error) {
	ctx, cancel := context.WithTimeout(ctx, 5*time.Minute)
	defer cancel()
	result := make(chan string, 1)
	mux := http.NewServeMux()
	mux.HandleFunc("GET /callback", func(w http.ResponseWriter, r *http.Request) {
		q := r.URL.Query()
		w.Header().Set("Content-Type", "text/plain; charset=utf-8")
		w.Header().Set("Cache-Control", "no-store")
		if q.Get("state") != state || q.Get("iss") != issuer {
			http.Error(w, "Invalid authorization response.", http.StatusBadRequest)
			return
		}
		code := q.Get("code")
		if q.Get("error") != "" || code == "" {
			code = ""
			fmt.Fprintln(w, "Authorization was denied. Return to your terminal.")
		} else {
			fmt.Fprintln(w, "Authorization received. Return to your terminal to finish signing in.")
		}
		result <- code
	})
	server := &http.Server{Handler: mux, ReadHeaderTimeout: 5 * time.Second}
	go server.Serve(listener)
	defer server.Shutdown(context.Background())

	if noBrowser || !openBrowser(authURL) {
		fmt.Fprintf(stderr, "Open this URL in your browser to authorize Umami CLI:\n%s\n", authURL)
	} else {
		fmt.Fprintln(stderr, "Complete authorization in your browser.")
	}
	select {
	case <-ctx.Done():
		return "", fmt.Errorf("waiting for OAuth callback: %w", ctx.Err())
	case code := <-result:
		if code == "" {
			return "", errors.New("OAuth authorization denied")
		}
		return code, nil
	}
}

func openBrowser(target string) bool {
	var cmd *exec.Cmd
	switch runtime.GOOS {
	case "darwin":
		cmd = exec.Command("open", target)
	case "windows":
		cmd = exec.Command("rundll32", "url.dll,FileProtocolHandler", target)
	default:
		cmd = exec.Command("xdg-open", target)
	}
	if err := cmd.Start(); err != nil {
		return false
	}
	go cmd.Wait()
	return true
}
