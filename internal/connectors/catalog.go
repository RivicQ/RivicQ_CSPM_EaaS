package connectors

// Provider status values. They describe code availability in this repository,
// never a live customer authorization. Per-tenant configuration state is
// reported separately by the integrations API.
const (
	StatusImplemented = "implemented"
	StatusLegacy      = "legacy"
	StatusPlanned     = "planned"
	StatusBlocked     = "blocked"
)

// Provider is one entry in the connector catalog.
type Provider struct {
	ID           string   `json:"id"`
	Name         string   `json:"name"`
	Vendor       string   `json:"vendor"`
	Category     string   `json:"category"`
	Status       string   `json:"status"`
	Auth         string   `json:"auth"`
	Summary      string   `json:"summary"`
	DocsURL      string   `json:"docs_url"`
	Capabilities []string `json:"capabilities"`
	Data         []string `json:"data"`
	Requires     []string `json:"requires"`
	Notes        []string `json:"notes,omitempty"`
}

// Catalog is the single source of truth for which connectors exist in code and
// which are still planned. Handlers and the console read from here so a planned
// adapter can never be presented as available.
func Catalog() []Provider {
	return []Provider{
		{
			ID: "vanta", Name: "Vanta", Vendor: "Vanta", Category: "compliance",
			Status: StatusImplemented, Auth: "oauth2_client_credentials",
			Summary: "Push RivicQ vulnerability and crypto findings into Vanta through the Build Integrations API.",
			DocsURL: "https://developer.vanta.com/reference/build-integrations/overview",
			Capabilities: []string{
				"private_integration", "public_integration_oauth", "idempotent_put_sync",
				"rate_limited_retry", "token_suspend",
			},
			Data:     []string{"vulnerable_component", "package_vulnerability_connectors", "secret", "security_task", "custom_resource (private only)"},
			Requires: []string{"client_id", "client_secret", "resource_ids"},
			Notes: []string{
				"Uses the Build Integrations API only; Manage Vanta and Auditor API scopes are never requested.",
				"Public marketplace distribution requires Vanta partner approval; local testing is a private integration.",
				"custom_resource is rejected for public integrations because Vanta restricts it to private integrations.",
			},
		},
		{
			ID: "ibm_key_protect", Name: "IBM Key Protect", Vendor: "IBM", Category: "key_management",
			Status: StatusImplemented, Auth: "ibm_cloud_iam_apikey",
			Summary:      "Read key and key-ring metadata from IBM Key Protect. Key material is never requested or stored.",
			DocsURL:      "https://cloud.ibm.com/docs/key-protect",
			Capabilities: []string{"key_metadata_inventory", "health_check"},
			Data:         []string{"key_metadata", "key_rings"},
			Requires:     []string{"api_key", "instance_id", "region"},
			Notes:        []string{"Only /api/v2/keys metadata endpoints are called; no payload or standard-key material is read."},
		},
		{
			ID: "ibm_qradar", Name: "IBM QRadar SIEM", Vendor: "IBM", Category: "siem",
			Status: StatusImplemented, Auth: "qradar_sec_token",
			Summary:      "Read offense metadata from the QRadar REST API for correlation with RivicQ findings.",
			DocsURL:      "https://ibmsecuritydocs.github.io/qradar_developer_guide/",
			Capabilities: []string{"offense_metadata_ingest", "health_check"},
			Data:         []string{"offenses"},
			Requires:     []string{"host", "sec_token", "api_version"},
			Notes:        []string{"Read-only metadata. AQL, log source payloads, and raw events are not fetched."},
		},
		{
			ID: "ibm_guardium_cklm", Name: "IBM Guardium Key Lifecycle Manager", Vendor: "IBM", Category: "key_management",
			Status: StatusPlanned, Auth: "vendor_specific",
			Summary:      "Key lifecycle metadata adapter. Requires the customer's Guardium SKLM deployment and API documentation.",
			DocsURL:      "https://www.ibm.com/docs/en/skLM",
			Capabilities: []string{"key_lifecycle_metadata"}, Data: []string{"key_metadata"},
			Requires: []string{"endpoint", "credentials"}, Notes: []string{"No adapter is shipped; do not claim Guardium CKLM support."},
		},
		{
			ID: "ibm_guardium", Name: "IBM Guardium Data Protection", Vendor: "IBM", Category: "data_security",
			Status: StatusPlanned, Auth: "vendor_specific",
			Summary: "Database activity and crypto inventory adapter.", DocsURL: "https://www.ibm.com/docs/en/guardium",
			Capabilities: []string{"crypto_inventory"}, Data: []string{"data_activity", "crypto_inventory"},
			Requires: []string{"endpoint", "credentials"}, Notes: []string{"Planned; no adapter in this build."},
		},
		{
			ID: "ibm_security_verify", Name: "IBM Security Verify", Vendor: "IBM", Category: "identity",
			Status: StatusPlanned, Auth: "oauth2", Summary: "Identity and crypto inventory adapter.",
			DocsURL: "https://docs.verify.ibm.com/verify", Capabilities: []string{"identity_inventory"},
			Data: []string{"applications", "certificates"}, Requires: []string{"tenant_url", "oauth_client"},
			Notes: []string{"Planned; no adapter in this build."},
		},
		{
			ID: "ibm_instana", Name: "IBM Instana", Vendor: "IBM", Category: "observability",
			Status: StatusPlanned, Auth: "api_token", Summary: "Application and infrastructure crypto inventory adapter.",
			DocsURL: "https://www.ibm.com/docs/en/instana-observability", Capabilities: []string{"infrastructure_inventory"},
			Data: []string{"hosts", "applications"}, Requires: []string{"endpoint", "api_token"},
			Notes: []string{"Planned; no adapter in this build."},
		},
		{
			ID: "github_enterprise", Name: "GitHub Enterprise", Vendor: "GitHub", Category: "source_code",
			Status: StatusLegacy, Auth: "token", Summary: "Repository content scanning through the existing GitHub scanning routes.",
			DocsURL: "https://docs.github.com/en/enterprise-cloud@latest/rest", Capabilities: []string{"repository_scan"},
			Data: []string{"repositories", "findings"}, Requires: []string{"token"},
			Notes: []string{"Existing scan routes outside this connector framework; no OAuth app flow."},
		},
		{
			ID: "gitlab", Name: "GitLab", Vendor: "GitLab", Category: "source_code",
			Status: StatusPlanned, Auth: "oauth2_or_token", Summary: "Repository scanning connector for GitLab SaaS and self-managed.",
			DocsURL: "https://docs.gitlab.com/ee/api/", Capabilities: []string{"repository_scan"},
			Data: []string{"repositories", "findings"}, Requires: []string{"base_url", "token"},
			Notes: []string{"Planned; no adapter in this build."},
		},
		{
			ID: "aws", Name: "AWS", Vendor: "Amazon Web Services", Category: "cloud",
			Status: StatusImplemented, Auth: "iam_access_key_or_role",
			Summary:      "Read-only scan of one AWS account: keys, certificates, TLS, encryption at rest and public exposure.",
			DocsURL:      "https://docs.aws.amazon.com/IAM/latest/UserGuide/access_policies_create-console.html",
			Capabilities: []string{"posture_scan", "health_check"},
			Data:         []string{"kms_keys", "certificates", "load_balancers", "s3_buckets", "rds_instances", "ebs_volumes", "security_groups", "eks_clusters"},
			Requires:     []string{"access_key_id + secret_access_key, or role_arn"},
			Notes: []string{
				"Describe, list and get calls only. Object contents, database rows, secrets and key material are never read.",
				"Not covered: IAM users and policies, CloudTrail, Classic Load Balancers, CloudFront, and the account-wide S3 public access block.",
			},
		},
		{
			ID: "azure", Name: "Azure", Vendor: "Microsoft", Category: "cloud",
			Status: StatusLegacy, Auth: "azure_identity", Summary: "Cloud inventory through the existing cloud routes.",
			DocsURL: "https://learn.microsoft.com/azure/", Capabilities: []string{"cloud_inventory"},
			Data: []string{"resources"}, Requires: []string{"subscription", "credentials"},
			Notes: []string{"Existing /cloud routes; not managed by this connector framework."},
		},
		{
			ID: "gcp", Name: "Google Cloud", Vendor: "Google", Category: "cloud",
			Status: StatusLegacy, Auth: "service_account", Summary: "Cloud inventory and KMS metadata through the existing cloud routes.",
			DocsURL: "https://cloud.google.com/docs", Capabilities: []string{"cloud_inventory", "kms_metadata"},
			Data: []string{"kms_keys", "gke_workloads"}, Requires: []string{"project", "credentials"},
			Notes: []string{"Existing /cloud and /enterprise/gcp routes; not managed by this connector framework."},
		},
		{
			ID: "entra_id", Name: "Microsoft Entra ID", Vendor: "Microsoft", Category: "identity",
			Status: StatusPlanned, Auth: "oauth2_client_credentials", Summary: "Identity and enterprise application certificate inventory.",
			DocsURL: "https://learn.microsoft.com/graph/", Capabilities: []string{"identity_inventory"},
			Data: []string{"applications", "certificates", "service_principals"}, Requires: []string{"tenant_id", "client_id", "client_secret"},
			Notes: []string{"Planned; no adapter in this build."},
		},
		{
			ID: "hashicorp_vault", Name: "HashiCorp Vault", Vendor: "HashiCorp", Category: "secrets",
			Status: StatusPlanned, Auth: "token_or_approle", Summary: "PKI and transit engine metadata inventory; never reads secret values.",
			DocsURL: "https://developer.hashicorp.com/vault/api-docs", Capabilities: []string{"pki_inventory", "transit_keys"},
			Data: []string{"certificates", "transit_key_metadata"}, Requires: []string{"base_url", "token"},
			Notes: []string{"Planned; no adapter in this build."},
		},
		{
			ID: "servicenow", Name: "ServiceNow", Vendor: "ServiceNow", Category: "itsm",
			Status: StatusPlanned, Auth: "oauth2", Summary: "Create and update remediation tasks from RivicQ findings.",
			DocsURL: "https://developer.servicenow.com/", Capabilities: []string{"ticket_sync"},
			Data: []string{"incidents", "change_requests"}, Requires: []string{"instance_url", "oauth_client"},
			Notes: []string{"Planned; no adapter in this build."},
		},
		{
			ID: "jira", Name: "Jira", Vendor: "Atlassian", Category: "itsm",
			Status: StatusPlanned, Auth: "oauth2_or_token", Summary: "Create and update Jira issues from RivicQ findings.",
			DocsURL: "https://developer.atlassian.com/cloud/jira/platform/rest/v3/", Capabilities: []string{"ticket_sync"},
			Data: []string{"issues"}, Requires: []string{"base_url", "token"}, Notes: []string{"Planned; no adapter in this build."},
		},
		{
			ID: "splunk", Name: "Splunk", Vendor: "Splunk", Category: "siem",
			Status: StatusPlanned, Auth: "hec_token", Summary: "Forward RivicQ findings and connector audit events to Splunk.",
			DocsURL: "https://docs.splunk.com/Documentation/Splunk", Capabilities: []string{"event_forward"},
			Data: []string{"findings", "audit_events"}, Requires: []string{"hec_url", "hec_token"},
			Notes: []string{"A legacy monitoring stub exists under /monitoring; no verified forwarding adapter is shipped."},
		},
		{
			ID: "zoho_crm", Name: "Zoho CRM", Vendor: "Zoho", Category: "crm",
			Status: StatusLegacy, Auth: "oauth2_refresh_token", Summary: "Lead capture through the existing RivicQ platform routes.",
			DocsURL: "https://www.zoho.com/crm/developer/docs/", Capabilities: []string{"lead_sync"},
			Data: []string{"leads"}, Requires: []string{"client_id", "client_secret", "refresh_token"},
			Notes: []string{"Existing /leads flow; Zoho Desk, Projects, and Books/Subscriptions are not implemented."},
		},
	}
}

// ProviderByID looks up a catalog entry.
func ProviderByID(id string) (Provider, bool) {
	for _, p := range Catalog() {
		if p.ID == id {
			return p, true
		}
	}
	return Provider{}, false
}

// Implemented reports whether a provider has a runnable adapter in this build.
func Implemented(id string) bool {
	p, ok := ProviderByID(id)
	return ok && p.Status == StatusImplemented
}
