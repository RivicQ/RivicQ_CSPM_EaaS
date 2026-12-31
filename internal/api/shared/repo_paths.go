package shared

import (
	"path"
	"strings"
)

// Limits shared by the GitHub and command-line repository scans. A scan that
// hits one must say so: silently skipped files look like clean files.
const (
	MaxRepoFiles        = 5000
	MaxRepoFileBytes    = 512 * 1024
	maxRepoArchiveBytes = 256 << 20
)

var skippedRepoDirs = map[string]bool{
	".git": true, "node_modules": true, "vendor": true, "dist": true, "coverage": true, "bin": true,
	"reports": true, ".terraform": true, ".next": true, ".venv": true, "venv": true,
	"site-packages": true, "__pycache__": true,
}

var fixtureRepoDirs = map[string]bool{"testdata": true, "fixtures": true, "datasets": true}

// RivicQ's own detectors name weak algorithms in order to find them.
var detectorSources = map[string]bool{
	"internal/discovery/tls_scanner.go":          true,
	"internal/discovery/ssh_scanner.go":          true,
	"internal/discovery/http_scanner.go":         true,
	"internal/api/shared/github_content_scan.go": true,
	"internal/cryptoscan/detect.go":              true,
	"internal/intelligence/pqc_class.go":         true,
}

// RepoDirIncluded reports whether files under a directory name are scanned.
func RepoDirIncluded(name string, includeFixtures bool) bool {
	return !skippedRepoDirs[name] && (includeFixtures || !fixtureRepoDirs[name])
}

// RepoPathIncluded reports whether a repository file is worth analysing.
func RepoPathIncluded(rel string, includeFixtures bool) bool {
	dir, base := path.Split(rel)
	for _, part := range strings.Split(strings.Trim(dir, "/"), "/") {
		if !RepoDirIncluded(part, includeFixtures) {
			return false
		}
	}
	if strings.HasPrefix(rel, "web/build/") || strings.HasSuffix(base, "_test.go") || detectorSources[rel] {
		return false
	}
	return isInterestingPath(rel)
}
