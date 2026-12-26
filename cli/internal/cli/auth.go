package cli

import (
	"bufio"
	"context"
	"errors"
	"flag"
	"fmt"
	"io"
	"os"
	"strings"

	"github.com/xingkaixin/umami/cli/internal/client"
	"github.com/xingkaixin/umami/cli/internal/config"
	"github.com/xingkaixin/umami/cli/internal/oauth"
)

func configuredClient(ctx context.Context, cfg config.Config) (*client.Client, error) {
	token := cfg.Token
	if cfg.OAuthClientID != "" {
		var err error
		token, err = oauth.AccessToken(ctx, cfg.URL, cfg.OAuthClientID)
		if err != nil {
			return nil, err
		}
	}
	return client.New(cfg.URL, token), nil
}

func newClient(ctx context.Context, opts globalOptions) (*client.Client, config.Config, error) {
	cfg, _, err := config.Resolve(opts.URL, opts.Token, opts.Timezone)
	if err != nil {
		return nil, cfg, err
	}
	c, err := configuredClient(ctx, cfg)
	return c, cfg, err
}

func runAuth(ctx context.Context, opts globalOptions, args []string, stdin io.Reader, stdout, stderr io.Writer) error {
	if len(args) == 0 {
		return fmt.Errorf("usage: umami auth <login|status|logout>")
	}
	fs := flag.NewFlagSet("umami auth "+args[0], flag.ContinueOnError)
	fs.SetOutput(stderr)
	bindGlobalFlags(fs, &opts)
	var useOAuth, noBrowser, noVerify bool
	if args[0] == "login" {
		fs.BoolVar(&useOAuth, "oauth", false, "Authorize in a browser instead of saving an API token")
		fs.BoolVar(&noBrowser, "no-browser", false, "Print the OAuth authorization URL without opening it")
		fs.BoolVar(&noVerify, "no-verify", false, "Save an API token without verifying it")
	}
	if _, err := parseFlexible(fs, args[1:]); err != nil {
		return err
	}
	switch args[0] {
	case "logout":
		cfg, _, err := config.Load()
		if err != nil {
			return err
		}
		if cfg.OAuthClientID != "" {
			if err := oauth.Logout(ctx, cfg.URL, cfg.OAuthClientID); err != nil {
				return err
			}
		}
		path, err := config.Remove()
		if err != nil {
			return err
		}
		if opts.JSON {
			return writeJSON(stdout, map[string]any{"removed": path})
		}
		fmt.Fprintf(stdout, "Removed %s\n", path)
		return nil
	case "login", "status":
	default:
		return fmt.Errorf("unknown auth subcommand %q (expected login, status, logout)", args[0])
	}

	cfg, path, err := config.Resolve(opts.URL, opts.Token, opts.Timezone)
	if err != nil {
		return err
	}
	if args[0] == "status" {
		return authStatus(ctx, cfg, path, opts.JSON, stdout)
	}
	if cfg.URL == "" {
		return errors.New("--url is required (e.g. https://umami.example.com)")
	}
	if useOAuth && (noVerify || opts.Token != "" || strings.TrimSpace(os.Getenv("UMAMI_TOKEN")) != "") {
		return errors.New("--oauth cannot be combined with --token, UMAMI_TOKEN or --no-verify")
	}
	if noBrowser && !useOAuth {
		return errors.New("--no-browser requires --oauth")
	}

	previous, _, err := config.Load()
	if err != nil {
		return err
	}
	var user client.VerifyResponse
	if useOAuth {
		cfg.URL = strings.TrimSuffix(cfg.URL, "/api")
		id, token, err := oauth.Login(ctx, cfg.URL, noBrowser, stderr)
		if err != nil {
			return err
		}
		user, err = client.New(cfg.URL, token.AccessToken).Verify(ctx)
		if err != nil {
			return fmt.Errorf("verify OAuth access: %w", err)
		}
		if err := oauth.Save(cfg.URL, id, token); err != nil {
			return err
		}
		cfg.OAuthClientID = id
		cfg.Token = ""
	} else {
		cfg.OAuthClientID = ""
		if cfg.Token == "" {
			cfg.Token, err = readTokenFromStdin(stdin)
			if err != nil {
				return err
			}
		}
		if cfg.Token == "" {
			return errors.New("provide --token, UMAMI_TOKEN or stdin, or use --oauth")
		}
		if !noVerify {
			user, err = client.New(cfg.URL, cfg.Token).Verify(ctx)
			if err != nil {
				return fmt.Errorf("verify token failed: %w", err)
			}
		}
	}
	path, err = config.Save(cfg)
	if err != nil {
		return err
	}
	if previous.OAuthClientID != "" && previous.OAuthClientID != cfg.OAuthClientID {
		if err := oauth.Logout(ctx, previous.URL, previous.OAuthClientID); err != nil {
			fmt.Fprintln(stderr, "Could not revoke the previous OAuth grant. Revoke it in Settings > Security.")
		}
	}
	if opts.JSON {
		result := authInfo(cfg, path)
		result["user"] = user
		return writeJSON(stdout, result)
	}
	if noVerify {
		fmt.Fprintf(stdout, "Saved config to %s (%s)\n", path, cfg.URL)
	} else {
		fmt.Fprintf(stdout, "Authenticated as %s (%s) on %s\nSaved config to %s\n", user.Username, user.Role, cfg.URL, path)
	}
	return nil
}

func authInfo(cfg config.Config, path string) map[string]any {
	info := map[string]any{"configPath": path, "url": cfg.URL, "timezone": cfg.Timezone, "configured": cfg.Configured()}
	if cfg.OAuthClientID != "" {
		info["authMethod"] = "oauth"
	} else {
		info["authMethod"] = "token"
		info["token"] = config.MaskToken(cfg.Token)
	}
	return info
}

func authStatus(ctx context.Context, cfg config.Config, path string, asJSON bool, stdout io.Writer) error {
	status := authInfo(cfg, path)
	var user client.VerifyResponse
	var err error
	if cfg.Configured() {
		var c *client.Client
		c, err = configuredClient(ctx, cfg)
		if err == nil {
			user, err = c.Verify(ctx)
		}
		status["authenticated"] = err == nil
		if err != nil {
			status["error"] = err.Error()
		} else {
			status["user"] = user
		}
	}
	if asJSON {
		return writeJSON(stdout, status)
	}
	fmt.Fprintf(stdout, "Config:   %s\nURL:      %s\n", path, emptyDash(cfg.URL))
	if cfg.OAuthClientID != "" {
		fmt.Fprintln(stdout, "Auth:     OAuth")
	} else {
		fmt.Fprintf(stdout, "Token:    %s\n", emptyDash(config.MaskToken(cfg.Token)))
	}
	if cfg.Timezone != "" {
		fmt.Fprintf(stdout, "Timezone: %s\n", cfg.Timezone)
	}
	if !cfg.Configured() {
		fmt.Fprintln(stdout, "Status:   not configured")
		return nil
	}
	if err != nil {
		return err
	}
	fmt.Fprintf(stdout, "User:     %s (%s)\n", user.Username, user.Role)
	return nil
}

func readTokenFromStdin(stdin io.Reader) (string, error) {
	if stdin == nil {
		return "", nil
	}
	scanner := bufio.NewScanner(stdin)
	if scanner.Scan() {
		return strings.TrimSpace(scanner.Text()), nil
	}
	return "", scanner.Err()
}
