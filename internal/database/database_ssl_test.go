package database

import (
	"strings"
	"testing"
)

func TestDSNSSLMode(t *testing.T) {
	cases := map[string]string{
		"postgres://u:p@db:5432/app?sslmode=verify-full": "verify-full",
		"postgresql://u:p@db/app?sslmode=require":        "require",
		"host=db user=u sslmode=verify-ca dbname=app":    "verify-ca",
		"host=db user=u dbname=app":                      "",
	}
	for dsn, want := range cases {
		if got := dsnSSLMode(dsn); got != want {
			t.Errorf("dsnSSLMode(%q) = %q, want %q", dsn, got, want)
		}
	}
}

func TestNewRejectsDisabledTLSInProduction(t *testing.T) {
	t.Setenv("RIVICQ_ENV", "production")
	t.Setenv("DATABASE_URL", "postgres://u:p@127.0.0.1:1/app?sslmode=disable")
	_, err := New(nil)
	if err == nil || !strings.Contains(err.Error(), "sslmode") {
		t.Fatalf("expected production sslmode rejection, got %v", err)
	}
}
