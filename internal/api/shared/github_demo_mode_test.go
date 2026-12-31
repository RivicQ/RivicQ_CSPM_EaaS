package shared

import "testing"

func TestDemoFixtureIsOptInInProduction(t *testing.T) {
	for _, tc := range []struct {
		env, demo string
		want      bool
	}{
		{"", "", true},
		{"production", "", false},
		{"production", "true", true},
		{"", "false", false},
	} {
		for _, key := range []string{"RIVICQ_ENV", "APP_ENV", "ENV"} {
			t.Setenv(key, "")
		}
		t.Setenv("CRYPTOBOM_ENV", tc.env)
		t.Setenv("DEMO_MODE", tc.demo)
		if got := demoModeEnabled(); got != tc.want {
			t.Errorf("env=%q DEMO_MODE=%q: got %v, want %v", tc.env, tc.demo, got, tc.want)
		}
	}
}
