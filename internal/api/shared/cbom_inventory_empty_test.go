package shared

import "testing"

func TestSummaryFromCBOMScansEmptyHasNoPassingScore(t *testing.T) {
	if got := SummaryFromCBOMScans(nil)["compliance_score"]; got != 0 {
		t.Fatalf("compliance_score = %v for an empty inventory, want 0", got)
	}
}
