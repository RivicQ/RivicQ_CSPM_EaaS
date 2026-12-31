// Package connectors provides the shared building blocks used by every
// RivicQ enterprise connector: AES-256-GCM credential sealing, retry with
// exponential backoff, a token-bucket rate limiter and the connector catalog.
//
// Nothing in this package talks to a specific vendor API; vendor adapters live
// in internal/vanta and internal/ibmconnectors.
package connectors

import (
	"crypto/aes"
	"crypto/cipher"
	"crypto/rand"
	"encoding/base64"
	"encoding/hex"
	"errors"
	"fmt"
	"io"
	"os"
	"strings"
)

// EnvEncryptionKey names the environment variable holding the 32-byte
// credential sealing key. Accepted encodings: base64 (standard or URL-safe),
// hex, or a raw 32-byte string.
const EnvEncryptionKey = "RIVICQ_INTEGRATION_ENCRYPTION_KEY"

var (
	// ErrEncryptionKeyUnavailable is returned when no sealing key is configured.
	ErrEncryptionKeyUnavailable = errors.New("integration credential encryption key is not configured (set " + EnvEncryptionKey + ")")
	// ErrCredentialDecrypt is returned when stored ciphertext cannot be opened.
	ErrCredentialDecrypt = errors.New("connector credential could not be decrypted")
)

// EncryptionKeyFromEnv loads and validates the credential sealing key.
func EncryptionKeyFromEnv() ([]byte, error) {
	return parseEncryptionKey(os.Getenv(EnvEncryptionKey))
}

func parseEncryptionKey(raw string) ([]byte, error) {
	raw = strings.TrimSpace(raw)
	if raw == "" {
		return nil, ErrEncryptionKeyUnavailable
	}
	if decoded, err := base64.StdEncoding.DecodeString(raw); err == nil && len(decoded) == 32 {
		return decoded, nil
	}
	if decoded, err := base64.RawURLEncoding.DecodeString(raw); err == nil && len(decoded) == 32 {
		return decoded, nil
	}
	if decoded, err := hex.DecodeString(raw); err == nil && len(decoded) == 32 {
		return decoded, nil
	}
	if len(raw) == 32 {
		return []byte(raw), nil
	}
	return nil, fmt.Errorf("%s must decode to exactly 32 bytes (base64, hex, or raw)", EnvEncryptionKey)
}

// EncryptSecret seals plaintext with AES-256-GCM. The additional authenticated
// data binds the ciphertext to its owner (for example tenant + connector ID) so
// a row cannot be copied to another tenant and decrypted.
func EncryptSecret(plaintext []byte, key []byte, aad string) (string, error) {
	if len(key) != 32 {
		return "", fmt.Errorf("encryption key must be 32 bytes, got %d", len(key))
	}
	block, err := aes.NewCipher(key)
	if err != nil {
		return "", err
	}
	gcm, err := cipher.NewGCM(block)
	if err != nil {
		return "", err
	}
	nonce := make([]byte, gcm.NonceSize())
	if _, err := io.ReadFull(rand.Reader, nonce); err != nil {
		return "", err
	}
	sealed := gcm.Seal(nonce, nonce, plaintext, []byte(aad))
	return base64.StdEncoding.EncodeToString(sealed), nil
}

// DecryptSecret opens a value produced by EncryptSecret.
func DecryptSecret(token string, key []byte, aad string) ([]byte, error) {
	if len(key) != 32 {
		return nil, fmt.Errorf("encryption key must be 32 bytes, got %d", len(key))
	}
	raw, err := base64.StdEncoding.DecodeString(strings.TrimSpace(token))
	if err != nil {
		return nil, ErrCredentialDecrypt
	}
	block, err := aes.NewCipher(key)
	if err != nil {
		return nil, ErrCredentialDecrypt
	}
	gcm, err := cipher.NewGCM(block)
	if err != nil {
		return nil, ErrCredentialDecrypt
	}
	if len(raw) < gcm.NonceSize() {
		return nil, ErrCredentialDecrypt
	}
	nonce, ciphertext := raw[:gcm.NonceSize()], raw[gcm.NonceSize():]
	plain, err := gcm.Open(nil, nonce, ciphertext, []byte(aad))
	if err != nil {
		return nil, ErrCredentialDecrypt
	}
	return plain, nil
}

// CredentialAAD returns the canonical AAD binding for a stored connector
// credential.
func CredentialAAD(tenantID, connectorID string) string {
	return "rivicq.connector.v1:" + tenantID + ":" + connectorID
}
