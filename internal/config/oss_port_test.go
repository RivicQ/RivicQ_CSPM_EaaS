package config

import "testing"

func TestLoadOSSPort(t *testing.T) {
	for _, tc := range []struct{ name, own, platform, want string }{
		{"default", "", "", "8080"},
		{"platform port", "", "10000", "10000"},
		{"explicit port wins", "9000", "10000", "9000"},
	} {
		t.Run(tc.name, func(t *testing.T) {
			t.Setenv("CRYPTOBOM_PORT", tc.own)
			t.Setenv("PORT", tc.platform)
			cfg, err := LoadOSS()
			if err != nil {
				t.Fatal(err)
			}
			if cfg.Server.Port != tc.want {
				t.Fatalf("port = %q, want %q", cfg.Server.Port, tc.want)
			}
		})
	}
}
