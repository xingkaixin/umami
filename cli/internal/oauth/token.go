package oauth

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"net/url"
	"strings"
	"time"

	"github.com/zalando/go-keyring"
	"golang.org/x/oauth2"
)

const service = "umami-cli"

var httpClient = &http.Client{
	Timeout:       30 * time.Second,
	CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse },
}

func withClient(ctx context.Context) context.Context {
	return context.WithValue(ctx, oauth2.HTTPClient, httpClient)
}

func clientConfig(base, id string) oauth2.Config {
	return oauth2.Config{
		ClientID: id,
		Scopes:   []string{"analytics:read", "offline_access"},
		Endpoint: oauth2.Endpoint{
			AuthURL:   base + "/oauth/authorize",
			TokenURL:  base + "/oauth/token",
			AuthStyle: oauth2.AuthStyleInParams,
		},
	}
}

func Save(base, id string, token *oauth2.Token) error {
	data, err := json.Marshal(token)
	if err != nil {
		return err
	}
	if err := keyring.Set(service, base+"/"+id, string(data)); err != nil {
		return fmt.Errorf("save OAuth credentials in system keyring: %w", err)
	}
	return nil
}

func load(base, id string) (*oauth2.Token, error) {
	raw, err := keyring.Get(service, base+"/"+id)
	if err != nil {
		return nil, fmt.Errorf("read OAuth credentials from system keyring: %w", err)
	}
	var token oauth2.Token
	if json.Unmarshal([]byte(raw), &token) != nil || token.RefreshToken == "" {
		return nil, errors.New("invalid OAuth credentials, run umami auth login --oauth")
	}
	return &token, nil
}

func AccessToken(ctx context.Context, base, id string) (string, error) {
	token, err := load(base, id)
	if err != nil {
		return "", err
	}
	if token.Valid() {
		return token.AccessToken, nil
	}
	cfg := clientConfig(base, id)
	fresh, err := cfg.TokenSource(withClient(ctx), token).Token()
	if err != nil {
		return "", errors.New("OAuth refresh failed, check your connection or run umami auth login --oauth")
	}
	if err := Save(base, id, fresh); err != nil {
		return "", err
	}
	return fresh.AccessToken, nil
}

func Logout(ctx context.Context, base, id string) error {
	token, err := load(base, id)
	if errors.Is(err, keyring.ErrNotFound) {
		return nil
	}
	if err != nil {
		return err
	}
	form := url.Values{
		"client_id":       {id},
		"token":           {token.RefreshToken},
		"token_type_hint": {"refresh_token"},
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, base+"/oauth/token", strings.NewReader(form.Encode()))
	if err != nil {
		return err
	}
	req.Header.Set("Content-Type", "application/x-www-form-urlencoded")
	resp, err := httpClient.Do(req)
	if err != nil {
		return fmt.Errorf("revoke OAuth authorization: %w", err)
	}
	defer resp.Body.Close()
	if resp.StatusCode/100 != 2 {
		return fmt.Errorf("revoke OAuth authorization: HTTP %d", resp.StatusCode)
	}
	return keyring.Delete(service, base+"/"+id)
}
