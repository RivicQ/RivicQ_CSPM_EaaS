package shared

import (
	"archive/tar"
	"bytes"
	"compress/gzip"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/sirupsen/logrus"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func fakeGitHub(t *testing.T, files map[string]string) {
	t.Helper()
	var buf bytes.Buffer
	gz := gzip.NewWriter(&buf)
	tw := tar.NewWriter(gz)
	for name, body := range files {
		require.NoError(t, tw.WriteHeader(&tar.Header{Name: "o-r-abc/" + name, Mode: 0o644, Size: int64(len(body)), Typeflag: tar.TypeReg}))
		_, err := tw.Write([]byte(body))
		require.NoError(t, err)
	}
	require.NoError(t, tw.Close())
	require.NoError(t, gz.Close())
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch {
		case r.URL.Path == "/repos/o/r":
			_ = json.NewEncoder(w).Encode(map[string]string{"default_branch": "main", "full_name": "o/r"})
		case r.URL.Path == "/repos/o/r/commits/main":
			_ = json.NewEncoder(w).Encode(map[string]string{"sha": "abc123"})
		case strings.HasPrefix(r.URL.Path, "/repos/o/r/tarball/"):
			_, _ = w.Write(buf.Bytes())
		default:
			http.NotFound(w, r)
		}
	}))
	t.Cleanup(srv.Close)
	t.Setenv("GITHUB_API_BASE", srv.URL)
}

// Files late in the alphabet used to be dropped without a word.
func TestScanGitHubRepoReadsEveryFile(t *testing.T) {
	files := map[string]string{"src/zz_weak.go": "package a\n\nimport \"crypto/md5\"\n"}
	for i := 0; i < 150; i++ {
		files[fmt.Sprintf("a/file%03d.go", i)] = "package a\n"
	}
	fakeGitHub(t, files)
	log := logrus.New()
	log.SetOutput(io.Discard)
	got := scanGitHubRepo(context.Background(), "t", "o/r", "crypto", false, log)
	require.Equal(t, "completed", got.Status, got.Error)
	assert.Equal(t, 151, got.FileCount)
	assert.Equal(t, "abc123", got.CommitSHA)
	require.Len(t, got.CryptoFindings, 1)
	assert.Equal(t, "src/zz_weak.go", got.CryptoFindings[0].FilePath)
	assert.Equal(t, 3, got.CryptoFindings[0].LineNumber)
}

func TestSplitRepoRejectsPathTricks(t *testing.T) {
	for _, bad := range []string{"../user", "o/..", "o/r?x=1", "o/r#x", "o/%2e%2e", "o"} {
		_, _, ok := splitRepo(bad)
		assert.False(t, ok, bad)
	}
	owner, name, ok := splitRepo("https://github.com/RivicQ/RivicQ_CSPM_EaaS.git")
	assert.True(t, ok)
	assert.Equal(t, "RivicQ/RivicQ_CSPM_EaaS", owner+"/"+name)
}

func ruleHits(files ...RepoFile) map[string]int {
	out := map[string]int{}
	for _, f := range AnalyzeRepositoryFiles("r", files, false).CryptoFindings {
		out[f.RuleID] = f.LineNumber
	}
	return out
}

func TestAnalyzeRepositoryFiles_FalsePositives(t *testing.T) {
	assert.Empty(t, ruleHits(
		RepoFile{"package-lock.json", `"node_modules/@aws-crypto/sha1-browser": {}`},
		RepoFile{"ci.sh.yml", `JWT_SECRET="$(openssl rand -hex 48)"`},
		RepoFile{"run.sh", `ADMIN_PASSWORD="$BOOTSTRAP_PASSWORD"`},
		RepoFile{"run2.sh", `password = '$BOOTSTRAP_PASSWORD'`},
		RepoFile{"a.ts", `nativeToken: '0x0000000000000000000000000000000000000000'`},
		RepoFile{"main.tf", "resource \"aws_security_group\" \"a\" {\n  egress {\n    cidr_blocks = [\"0.0.0.0/0\"]\n  }\n}\n"},
	))
}

func TestAnalyzeRepositoryFiles_StillFindsRealProblems(t *testing.T) {
	// The placeholder on line 1 must not hide the credential on line 2.
	got := ruleHits(RepoFile{"a.py", "password = 'changeme-please-now'\npassword = 'hunter2hunter2'\n"})
	assert.Equal(t, 2, got["secret.generic-assignment"])

	got = ruleHits(RepoFile{"b.py", "password = '$ecretPass-2024'\n"})
	assert.Equal(t, 1, got["secret.generic-assignment"])

	got = ruleHits(RepoFile{"main.tf", "egress {\n  cidr_blocks = [\"0.0.0.0/0\"]\n}\ningress {\n  cidr_blocks = [\"0.0.0.0/0\"]\n}\n"})
	assert.Equal(t, 5, got["iac.open-cidr"])

	got = ruleHits(RepoFile{"variables.tf", "variable \"allowed\" {\n  default = [\"0.0.0.0/0\"]\n}\n"})
	assert.Equal(t, 2, got["iac.open-cidr"])
}
