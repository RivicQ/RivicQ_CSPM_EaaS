package cloudposture

import (
	"context"
	"errors"
	"fmt"
	"os"
	"regexp"
	"strings"
	"time"

	"github.com/aws/aws-sdk-go-v2/aws"
	"github.com/aws/aws-sdk-go-v2/config"
	"github.com/aws/aws-sdk-go-v2/credentials"
	"github.com/aws/aws-sdk-go-v2/credentials/stscreds"
	"github.com/aws/aws-sdk-go-v2/service/acm"
	acmtypes "github.com/aws/aws-sdk-go-v2/service/acm/types"
	"github.com/aws/aws-sdk-go-v2/service/ec2"
	ec2types "github.com/aws/aws-sdk-go-v2/service/ec2/types"
	"github.com/aws/aws-sdk-go-v2/service/eks"
	elb "github.com/aws/aws-sdk-go-v2/service/elasticloadbalancingv2"
	elbtypes "github.com/aws/aws-sdk-go-v2/service/elasticloadbalancingv2/types"
	"github.com/aws/aws-sdk-go-v2/service/kms"
	kmstypes "github.com/aws/aws-sdk-go-v2/service/kms/types"
	"github.com/aws/aws-sdk-go-v2/service/rds"
	"github.com/aws/aws-sdk-go-v2/service/s3"
	"github.com/aws/aws-sdk-go-v2/service/sts"
	"github.com/aws/smithy-go"
)

const defaultAWSRegion = "us-east-1"

// EnvAllowSameAccount lets a self-hosted operator scan the AWS account that the
// RivicQ server itself runs in through the role-based connector.
const EnvAllowSameAccount = "RIVICQ_AWS_ALLOW_SAME_ACCOUNT"

var (
	awsRegionRe    = regexp.MustCompile(`^[a-z]{2}(-[a-z]+)+-\d{1,2}$`)
	awsRoleARNRe   = regexp.MustCompile(`^arn:aws(-[a-z]+)*:iam::(\d{12}):role/[\w+=,.@/-]{1,512}$`)
	awsAccessKeyRe = regexp.MustCompile(`^AKIA[A-Z0-9]{12,124}$`)
)

// AWSConfig selects how to reach the account. Exactly one of RoleARN or
// AccessKeyID may be set; with neither, the default AWS credential chain of the
// machine is used (CLI and IDE use only).
type AWSConfig struct {
	RoleARN         string
	ExternalID      string
	AccessKeyID     string
	SecretAccessKey string
	Profile         string
	// Regions to scan. Empty scans every region enabled in the account.
	Regions []string

	// endpoint redirects all calls to a local fake in tests.
	endpoint string
}

// NormalizeRegions trims, lowercases, de-duplicates and validates AWS regions.
func NormalizeRegions(in []string) ([]string, error) {
	var out []string
	seen := map[string]bool{}
	for _, r := range in {
		r = strings.ToLower(strings.TrimSpace(r))
		if r == "" || seen[r] {
			continue
		}
		if !awsRegionRe.MatchString(r) {
			return nil, fmt.Errorf("invalid AWS region %q", r)
		}
		seen[r] = true
		out = append(out, r)
	}
	return out, nil
}

// Validate checks the shape of the configuration without any network call.
func (c AWSConfig) Validate() error {
	if _, err := NormalizeRegions(c.Regions); err != nil {
		return err
	}
	if c.RoleARN != "" && c.AccessKeyID != "" {
		return errors.New("use either role_arn or an access key, not both")
	}
	if c.RoleARN != "" {
		if !awsRoleARNRe.MatchString(c.RoleARN) {
			return errors.New("role_arn must look like arn:aws:iam::123456789012:role/RivicQReadOnly")
		}
		if c.ExternalID == "" {
			return errors.New("an external ID is required with role_arn")
		}
	}
	if c.AccessKeyID != "" {
		if !awsAccessKeyRe.MatchString(c.AccessKeyID) {
			return errors.New("access_key_id must be a long-term AWS access key ID that starts with AKIA")
		}
		if c.SecretAccessKey == "" {
			return errors.New("secret_access_key is required with access_key_id")
		}
	}
	return nil
}

func (c AWSConfig) load(ctx context.Context) (aws.Config, error) {
	if err := c.Validate(); err != nil {
		return aws.Config{}, err
	}
	regions, _ := NormalizeRegions(c.Regions)

	if c.AccessKeyID != "" {
		// Built by hand so nothing from the server's own environment or
		// profile can leak into a customer's connector.
		cfg := aws.Config{
			Region:      defaultAWSRegion,
			Credentials: aws.NewCredentialsCache(credentials.NewStaticCredentialsProvider(c.AccessKeyID, c.SecretAccessKey, "")),
		}
		if len(regions) > 0 {
			cfg.Region = regions[0]
		}
		if c.endpoint != "" {
			cfg.BaseEndpoint = aws.String(c.endpoint)
		}
		return cfg, nil
	}

	var opts []func(*config.LoadOptions) error
	if c.Profile != "" {
		opts = append(opts, config.WithSharedConfigProfile(c.Profile))
	}
	if len(regions) > 0 {
		opts = append(opts, config.WithRegion(regions[0]))
	}
	cfg, err := config.LoadDefaultConfig(ctx, opts...)
	if err != nil {
		return aws.Config{}, fmt.Errorf("load AWS configuration: %w", err)
	}
	if cfg.Region == "" {
		cfg.Region = defaultAWSRegion
	}
	if c.endpoint != "" {
		cfg.BaseEndpoint = aws.String(c.endpoint)
	}
	if c.RoleARN == "" {
		return cfg, nil
	}

	stsClient := sts.NewFromConfig(cfg)
	self, err := stsClient.GetCallerIdentity(ctx, &sts.GetCallerIdentityInput{})
	if err != nil {
		return aws.Config{}, fmt.Errorf("the RivicQ server has no AWS identity of its own, so it cannot assume a customer role (use an access key instead): %w", err)
	}
	// Otherwise a tenant could name a role in the operator's own account that
	// happens to trust this server.
	if roleAccount := awsRoleARNRe.FindStringSubmatch(c.RoleARN)[2]; roleAccount == aws.ToString(self.Account) && os.Getenv(EnvAllowSameAccount) != "true" {
		return aws.Config{}, errors.New("role_arn belongs to the account that runs this RivicQ server; the operator must allow this with " + EnvAllowSameAccount + "=true")
	}
	cfg.Credentials = aws.NewCredentialsCache(stscreds.NewAssumeRoleProvider(stsClient, c.RoleARN, func(o *stscreds.AssumeRoleOptions) {
		o.ExternalID = aws.String(c.ExternalID)
		o.RoleSessionName = "rivicq-posture-scan"
	}))
	return cfg, nil
}

// VerifyAWS confirms the credentials work and returns the account ID.
func VerifyAWS(ctx context.Context, c AWSConfig) (string, error) {
	cfg, err := c.load(ctx)
	if err != nil {
		return "", err
	}
	return awsAccount(ctx, cfg)
}

func awsAccount(ctx context.Context, cfg aws.Config) (string, error) {
	id, err := sts.NewFromConfig(cfg).GetCallerIdentity(ctx, &sts.GetCallerIdentityInput{})
	if err != nil {
		switch awsErrorCode(err) {
		case "InvalidClientTokenId", "UnrecognizedClientException":
			return "", errors.New("AWS does not recognize this access key: check the access key ID, and that the key is still active")
		case "SignatureDoesNotMatch":
			return "", errors.New("the secret access key does not match the access key ID")
		case "AccessDenied":
			return "", fmt.Errorf("AWS refused access, so check the role's trust policy and external ID: %w", err)
		}
		return "", fmt.Errorf("could not reach AWS with these credentials: %w", err)
	}
	return aws.ToString(id.Account), nil
}

// AWSReadOnlyPolicy is the smallest IAM policy the scan needs. It grants no
// write action and no access to object contents, database rows or secrets.
const AWSReadOnlyPolicy = `{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "RivicQReadOnlyPosture",
      "Effect": "Allow",
      "Action": [
        "acm:ListCertificates",
        "ec2:DescribeRegions",
        "ec2:DescribeSecurityGroups",
        "ec2:DescribeVolumes",
        "eks:DescribeCluster",
        "eks:ListClusters",
        "elasticloadbalancing:DescribeListeners",
        "elasticloadbalancing:DescribeLoadBalancers",
        "elasticloadbalancing:DescribeSSLPolicies",
        "kms:DescribeKey",
        "kms:GetKeyRotationStatus",
        "kms:ListKeys",
        "rds:DescribeDBInstances",
        "s3:GetBucketLocation",
        "s3:GetBucketPolicyStatus",
        "s3:GetBucketPublicAccessBlock",
        "s3:ListAllMyBuckets"
      ],
      "Resource": "*"
    }
  ]
}`

// ServerAWSAccount returns the AWS account this server runs in. It fails when
// the server has no AWS identity, in which case role access cannot work.
func ServerAWSAccount(ctx context.Context) (string, error) {
	cfg, err := AWSConfig{}.load(ctx)
	if err != nil {
		return "", err
	}
	return awsAccount(ctx, cfg)
}

type awsScanner struct {
	*collector
	cfg aws.Config
}

// ScanAWS runs every AWS check. It returns an error only when the account
// cannot be reached at all; a single unreadable service makes the report
// partial instead.
func ScanAWS(ctx context.Context, c AWSConfig) (*Report, error) {
	cfg, err := c.load(ctx)
	if err != nil {
		return nil, err
	}
	account, err := awsAccount(ctx, cfg)
	if err != nil {
		return nil, err
	}
	s := &awsScanner{collector: newCollector("aws", account), cfg: cfg}

	regions, _ := NormalizeRegions(c.Regions)
	if len(regions) == 0 {
		regions = s.enabledRegions(ctx)
	}
	s.report.Regions = regions

	jobs := []func(){func() { s.run(ctx, "s3", "", s.scanS3) }}
	for _, region := range regions {
		for _, svc := range []struct {
			name string
			fn   func(context.Context, string) error
		}{
			{"kms", s.scanKMS}, {"acm", s.scanACM}, {"elb", s.scanELB}, {"rds", s.scanRDS},
			{"ec2-volumes", s.scanVolumes}, {"ec2-security-groups", s.scanSecurityGroups}, {"eks", s.scanEKS},
		} {
			jobs = append(jobs, func() { s.run(ctx, svc.name, region, svc.fn) })
		}
	}
	runAll(jobs)
	return s.finish(), nil
}

func (s *awsScanner) run(ctx context.Context, service, region string, fn func(context.Context, string) error) {
	if err := fn(ctx, region); err != nil {
		s.fail(service, region, err)
		return
	}
	s.check(Check{Service: service, Region: region, Status: CheckOK})
}

func (s *awsScanner) fail(service, region string, err error) {
	status := CheckError
	if awsDenied(err) {
		status = CheckDenied
	}
	s.check(Check{Service: service, Region: region, Status: status, Message: err.Error()})
}

func awsErrorCode(err error) string {
	var api smithy.APIError
	if errors.As(err, &api) {
		return api.ErrorCode()
	}
	return ""
}

func awsDenied(err error) bool {
	code := awsErrorCode(err)
	return strings.Contains(code, "AccessDenied") || strings.Contains(code, "Unauthorized") || code == "AuthorizationError"
}

func (s *awsScanner) enabledRegions(ctx context.Context) []string {
	out, err := ec2.NewFromConfig(s.cfg).DescribeRegions(ctx, &ec2.DescribeRegionsInput{})
	if err != nil {
		s.fail("ec2-regions", s.cfg.Region, fmt.Errorf("could not list regions, only %s was scanned: %w", s.cfg.Region, err))
		return []string{s.cfg.Region}
	}
	var regions []string
	for _, r := range out.Regions {
		regions = append(regions, aws.ToString(r.RegionName))
	}
	return regions
}

func (s *awsScanner) scanS3(ctx context.Context, _ string) error {
	client := s3.NewFromConfig(s.cfg, func(o *s3.Options) { o.UsePathStyle = o.BaseEndpoint != nil })
	pages := s3.NewListBucketsPaginator(client, &s3.ListBucketsInput{MaxBuckets: aws.Int32(1000)})
	for pages.HasMorePages() {
		page, err := pages.NextPage(ctx)
		if err != nil {
			return err
		}
		for _, b := range page.Buckets {
			name := aws.ToString(b.Name)
			region := aws.ToString(b.BucketRegion)
			if region == "" {
				loc, err := client.GetBucketLocation(ctx, &s3.GetBucketLocationInput{Bucket: b.Name})
				if err != nil {
					s.fail("s3", "", fmt.Errorf("bucket %s: %w", name, err))
					continue
				}
				switch region = string(loc.LocationConstraint); region {
				case "":
					region = defaultAWSRegion
				case "EU":
					region = "eu-west-1"
				}
			}
			s.scanBucket(ctx, client, name, region)
		}
	}
	return nil
}

func (s *awsScanner) scanBucket(ctx context.Context, client *s3.Client, name, region string) {
	inRegion := func(o *s3.Options) { o.Region = region }
	s.asset(Asset{Type: "s3_bucket", ID: name, Name: name, Region: region})

	blocked := false
	pab, err := client.GetPublicAccessBlock(ctx, &s3.GetPublicAccessBlockInput{Bucket: &name}, inRegion)
	switch {
	case err == nil && pab.PublicAccessBlockConfiguration != nil:
		p := pab.PublicAccessBlockConfiguration
		blocked = aws.ToBool(p.BlockPublicAcls) && aws.ToBool(p.BlockPublicPolicy) && aws.ToBool(p.IgnorePublicAcls) && aws.ToBool(p.RestrictPublicBuckets)
	case err != nil && awsErrorCode(err) != "NoSuchPublicAccessBlockConfiguration":
		s.fail("s3", region, fmt.Errorf("bucket %s: %w", name, err))
		return
	}
	if blocked {
		return
	}

	public := false
	status, err := client.GetBucketPolicyStatus(ctx, &s3.GetBucketPolicyStatusInput{Bucket: &name}, inRegion)
	switch {
	case err == nil && status.PolicyStatus != nil:
		public = aws.ToBool(status.PolicyStatus.IsPublic)
	case err != nil && awsErrorCode(err) != "NoSuchBucketPolicy":
		s.fail("s3", region, fmt.Errorf("bucket %s: %w", name, err))
	}
	f := Finding{
		RuleID: "aws-s3-public-access-block", Severity: SeverityMedium, Region: region,
		Resource: "arn:aws:s3:::" + name, ResourceType: "s3_bucket",
		Title:       "S3 bucket does not block public access",
		Description: "Block Public Access is not fully on for this bucket, so a later policy or ACL change could expose it. An account-level block, which this scan does not read, may still protect it.",
		Remediation: "Turn on all four Block Public Access settings for the bucket, or for the whole account.",
	}
	if public {
		f.RuleID, f.Severity = "aws-s3-public-policy", SeverityHigh
		f.Title = "S3 bucket policy allows public access"
		f.Description = "AWS evaluates this bucket's policy as public. Unless an account-level block applies, which this scan does not read, anyone can use the access it grants."
		f.Remediation = "Remove the public statements from the bucket policy, then turn on all four Block Public Access settings."
	}
	s.finding(f)
}

func (s *awsScanner) scanKMS(ctx context.Context, region string) error {
	client := kms.NewFromConfig(s.cfg, func(o *kms.Options) { o.Region = region })
	pages := kms.NewListKeysPaginator(client, &kms.ListKeysInput{})
	for pages.HasMorePages() {
		page, err := pages.NextPage(ctx)
		if err != nil {
			return err
		}
		for _, k := range page.Keys {
			d, err := client.DescribeKey(ctx, &kms.DescribeKeyInput{KeyId: k.KeyId})
			if err != nil {
				s.fail("kms", region, fmt.Errorf("key %s: %w", aws.ToString(k.KeyId), err))
				continue
			}
			m := d.KeyMetadata
			if m == nil || m.KeyManager != kmstypes.KeyManagerTypeCustomer || !m.Enabled {
				continue
			}
			spec, arn := string(m.KeySpec), aws.ToString(m.Arn)
			safe := quantumSafe(spec)
			s.asset(Asset{
				Type: "kms_key", ID: arn, Name: aws.ToString(m.Description), Region: region, Algorithm: spec, QuantumSafe: safe,
				Attributes: map[string]string{"usage": string(m.KeyUsage), "origin": string(m.Origin)},
			})
			if safe != nil && !*safe {
				s.finding(Finding{
					RuleID: "aws-kms-quantum-vulnerable-key", Severity: SeverityLow, Region: region, Resource: arn, ResourceType: "kms_key",
					Title:       "KMS key uses a quantum-vulnerable algorithm (" + spec + ")",
					Description: "A large quantum computer could break this algorithm. It is not broken today, so this is a migration item.",
					Remediation: "Add the key to your post-quantum migration plan. For signing, AWS KMS offers ML-DSA key specs.",
				})
			}
			// Automatic rotation exists only for symmetric keys whose material AWS created.
			if m.KeySpec != kmstypes.KeySpecSymmetricDefault || m.Origin != kmstypes.OriginTypeAwsKms {
				continue
			}
			rot, err := client.GetKeyRotationStatus(ctx, &kms.GetKeyRotationStatusInput{KeyId: k.KeyId})
			if err != nil {
				s.fail("kms", region, fmt.Errorf("key %s: %w", aws.ToString(k.KeyId), err))
				continue
			}
			if !rot.KeyRotationEnabled {
				s.finding(Finding{
					RuleID: "aws-kms-rotation-disabled", Severity: SeverityMedium, Region: region, Resource: arn, ResourceType: "kms_key",
					Title:       "KMS key is not rotated automatically",
					Description: "Automatic rotation is off for this customer managed key.",
					Remediation: "Enable automatic key rotation in AWS KMS.",
				})
			}
		}
	}
	return nil
}

func (s *awsScanner) scanACM(ctx context.Context, region string) error {
	client := acm.NewFromConfig(s.cfg, func(o *acm.Options) { o.Region = region })
	// Without KeyTypes, ACM silently returns RSA certificates only.
	pages := acm.NewListCertificatesPaginator(client, &acm.ListCertificatesInput{
		Includes: &acmtypes.Filters{KeyTypes: acmtypes.KeyAlgorithm("").Values()},
	})
	for pages.HasMorePages() {
		page, err := pages.NextPage(ctx)
		if err != nil {
			return err
		}
		for _, cert := range page.CertificateSummaryList {
			arn, alg := aws.ToString(cert.CertificateArn), string(cert.KeyAlgorithm)
			a := Asset{Type: "acm_certificate", ID: arn, Name: aws.ToString(cert.DomainName), Region: region, Algorithm: alg, QuantumSafe: quantumSafe(alg)}
			if cert.NotAfter != nil {
				a.Attributes = map[string]string{"not_after": cert.NotAfter.UTC().Format(time.RFC3339)}
			}
			s.asset(a)
			if f, bad := certificateFinding(cert, time.Now()); bad {
				f.Region, f.Resource, f.ResourceType = region, arn, "acm_certificate"
				s.finding(f)
			}
			if cert.KeyAlgorithm == acmtypes.KeyAlgorithmRsa1024 {
				s.finding(Finding{
					RuleID: "aws-acm-weak-key", Severity: SeverityHigh, Region: region, Resource: arn, ResourceType: "acm_certificate",
					Title:       "Certificate uses a 1024-bit RSA key",
					Description: "1024-bit RSA is below current minimum key sizes and is rejected by browsers.",
					Remediation: "Replace the certificate with one that uses RSA 2048 or ECDSA P-256 or stronger.",
				})
			}
		}
	}
	return nil
}

func certificateFinding(cert acmtypes.CertificateSummary, now time.Time) (Finding, bool) {
	if cert.NotAfter == nil {
		return Finding{}, false
	}
	switch {
	case cert.NotAfter.Before(now):
		sev := SeverityLow
		if aws.ToBool(cert.InUse) {
			sev = SeverityHigh
		}
		return Finding{
			RuleID: "aws-acm-expired", Severity: sev, Title: "Certificate has expired",
			Description: "The certificate for " + aws.ToString(cert.DomainName) + " expired on " + cert.NotAfter.UTC().Format("2006-01-02") + ".",
			Remediation: "Replace the certificate, or delete it if nothing uses it.",
		}, true
	case cert.NotAfter.Before(now.Add(30*24*time.Hour)) && cert.RenewalEligibility != acmtypes.RenewalEligibilityEligible:
		return Finding{
			RuleID: "aws-acm-expiring", Severity: SeverityMedium, Title: "Certificate expires within 30 days",
			Description: "The certificate for " + aws.ToString(cert.DomainName) + " expires on " + cert.NotAfter.UTC().Format("2006-01-02") + " and AWS will not renew it automatically.",
			Remediation: "Import a renewed certificate before the expiry date.",
		}, true
	}
	return Finding{}, false
}

func (s *awsScanner) scanELB(ctx context.Context, region string) error {
	client := elb.NewFromConfig(s.cfg, func(o *elb.Options) { o.Region = region })
	var policies map[string][]string
	pages := elb.NewDescribeLoadBalancersPaginator(client, &elb.DescribeLoadBalancersInput{})
	for pages.HasMorePages() {
		page, err := pages.NextPage(ctx)
		if err != nil {
			return err
		}
		for _, lb := range page.LoadBalancers {
			arn, name := aws.ToString(lb.LoadBalancerArn), aws.ToString(lb.LoadBalancerName)
			s.asset(Asset{Type: "load_balancer", ID: arn, Name: name, Region: region, Attributes: map[string]string{"scheme": string(lb.Scheme), "type": string(lb.Type)}})
			if lb.Type == elbtypes.LoadBalancerTypeEnumGateway {
				continue
			}
			lps := elb.NewDescribeListenersPaginator(client, &elb.DescribeListenersInput{LoadBalancerArn: lb.LoadBalancerArn})
			for lps.HasMorePages() {
				lp, err := lps.NextPage(ctx)
				if err != nil {
					return err
				}
				for _, l := range lp.Listeners {
					if l.Protocol == elbtypes.ProtocolEnumHttp && lb.Scheme == elbtypes.LoadBalancerSchemeEnumInternetFacing && !redirectsToHTTPS(l) {
						s.finding(Finding{
							RuleID: "aws-elb-plain-http", Severity: SeverityMedium, Region: region, Resource: aws.ToString(l.ListenerArn), ResourceType: "load_balancer_listener",
							Title:       "Internet-facing load balancer serves plain HTTP",
							Description: fmt.Sprintf("Listener on port %d of %s does not redirect to HTTPS by default, so traffic can travel unencrypted.", aws.ToInt32(l.Port), name),
							Remediation: "Change the listener's default action to redirect to HTTPS.",
						})
					}
					policy := aws.ToString(l.SslPolicy)
					if policy == "" || l.Protocol == elbtypes.ProtocolEnumHttp {
						continue
					}
					if policies == nil {
						if policies, err = sslPolicies(ctx, client); err != nil {
							return err
						}
					}
					if old := legacyTLS(policies[policy]); old != "" {
						s.finding(Finding{
							RuleID: "aws-elb-legacy-tls", Severity: SeverityMedium, Region: region, Resource: aws.ToString(l.ListenerArn), ResourceType: "load_balancer_listener",
							Title:       "Load balancer accepts outdated TLS versions",
							Description: fmt.Sprintf("%s uses the policy %s, which allows %s.", name, policy, old),
							Remediation: "Choose a security policy that requires TLS 1.2 or later. Policies with PQ in the name also add post-quantum key exchange.",
						})
					}
				}
			}
		}
	}
	return nil
}

func sslPolicies(ctx context.Context, client *elb.Client) (map[string][]string, error) {
	out := map[string][]string{}
	var marker *string
	for {
		page, err := client.DescribeSSLPolicies(ctx, &elb.DescribeSSLPoliciesInput{Marker: marker})
		if err != nil {
			return nil, err
		}
		for _, p := range page.SslPolicies {
			out[aws.ToString(p.Name)] = p.SslProtocols
		}
		if marker = page.NextMarker; aws.ToString(marker) == "" {
			return out, nil
		}
	}
}

func legacyTLS(protocols []string) string {
	var old []string
	for _, p := range protocols {
		switch p {
		case "SSLv3", "TLSv1", "TLSv1.1":
			old = append(old, p)
		}
	}
	return strings.Join(old, " and ")
}

func redirectsToHTTPS(l elbtypes.Listener) bool {
	for _, a := range l.DefaultActions {
		if a.Type == elbtypes.ActionTypeEnumRedirect && a.RedirectConfig != nil && aws.ToString(a.RedirectConfig.Protocol) == "HTTPS" {
			return true
		}
	}
	return false
}

func (s *awsScanner) scanRDS(ctx context.Context, region string) error {
	client := rds.NewFromConfig(s.cfg, func(o *rds.Options) { o.Region = region })
	pages := rds.NewDescribeDBInstancesPaginator(client, &rds.DescribeDBInstancesInput{})
	for pages.HasMorePages() {
		page, err := pages.NextPage(ctx)
		if err != nil {
			return err
		}
		for _, db := range page.DBInstances {
			arn := aws.ToString(db.DBInstanceArn)
			s.asset(Asset{Type: "rds_instance", ID: arn, Name: aws.ToString(db.DBInstanceIdentifier), Region: region, Attributes: map[string]string{"engine": aws.ToString(db.Engine)}})
			if !aws.ToBool(db.StorageEncrypted) {
				s.finding(Finding{
					RuleID: "aws-rds-unencrypted", Severity: SeverityHigh, Region: region, Resource: arn, ResourceType: "rds_instance",
					Title: "Database storage is not encrypted", Description: "Data, backups and snapshots of this RDS database are stored unencrypted.",
					Remediation: "Copy a snapshot with encryption turned on and restore the database from it.",
				})
			}
			if aws.ToBool(db.PubliclyAccessible) {
				s.finding(Finding{
					RuleID: "aws-rds-public", Severity: SeverityHigh, Region: region, Resource: arn, ResourceType: "rds_instance",
					Title: "Database has a public address", Description: "This RDS database resolves to a public IP address. Only its security groups keep the internet out.",
					Remediation: "Turn off public access and reach the database through the VPC.",
				})
			}
		}
	}
	return nil
}

func (s *awsScanner) scanVolumes(ctx context.Context, region string) error {
	client := ec2.NewFromConfig(s.cfg, func(o *ec2.Options) { o.Region = region })
	pages := ec2.NewDescribeVolumesPaginator(client, &ec2.DescribeVolumesInput{})
	for pages.HasMorePages() {
		page, err := pages.NextPage(ctx)
		if err != nil {
			return err
		}
		for _, v := range page.Volumes {
			id := aws.ToString(v.VolumeId)
			s.asset(Asset{Type: "ebs_volume", ID: id, Region: region, Attributes: map[string]string{"encrypted": fmt.Sprint(aws.ToBool(v.Encrypted))}})
			if !aws.ToBool(v.Encrypted) {
				s.finding(Finding{
					RuleID: "aws-ebs-unencrypted", Severity: SeverityMedium, Region: region, Resource: id, ResourceType: "ebs_volume",
					Title: "Disk volume is not encrypted", Description: "This EBS volume and its snapshots are stored unencrypted.",
					Remediation: "Turn on EBS encryption by default for the region, then replace the volume from an encrypted snapshot copy.",
				})
			}
		}
	}
	return nil
}

func (s *awsScanner) scanSecurityGroups(ctx context.Context, region string) error {
	client := ec2.NewFromConfig(s.cfg, func(o *ec2.Options) { o.Region = region })
	pages := ec2.NewDescribeSecurityGroupsPaginator(client, &ec2.DescribeSecurityGroupsInput{})
	for pages.HasMorePages() {
		page, err := pages.NextPage(ctx)
		if err != nil {
			return err
		}
		for _, g := range page.SecurityGroups {
			exposed := map[string]bool{}
			var names []string
			for _, p := range g.IpPermissions {
				for _, n := range awsExposed(p) {
					if !exposed[n] {
						exposed[n] = true
						names = append(names, n)
					}
				}
			}
			id := aws.ToString(g.GroupId)
			s.asset(Asset{Type: "security_group", ID: id, Name: aws.ToString(g.GroupName), Region: region})
			if len(names) == 0 {
				continue
			}
			s.finding(Finding{
				RuleID: "aws-sg-open-admin-port", Severity: SeverityHigh, Region: region, Resource: id, ResourceType: "security_group",
				Title:       "Security group opens sensitive ports to the internet",
				Description: "Any address can reach: " + strings.Join(names, ", ") + ".",
				Remediation: "Limit the rule to known addresses, or use Systems Manager Session Manager or a VPN.",
			})
		}
	}
	return nil
}

func awsExposed(p ec2types.IpPermission) []string {
	open := false
	for _, r := range p.IpRanges {
		open = open || aws.ToString(r.CidrIp) == "0.0.0.0/0"
	}
	for _, r := range p.Ipv6Ranges {
		open = open || aws.ToString(r.CidrIpv6) == "::/0"
	}
	if !open {
		return nil
	}
	switch aws.ToString(p.IpProtocol) {
	case "-1":
		return exposedServices(0, 65535)
	case "tcp", "6":
		return exposedServices(int64(aws.ToInt32(p.FromPort)), int64(aws.ToInt32(p.ToPort)))
	}
	return nil
}

func (s *awsScanner) scanEKS(ctx context.Context, region string) error {
	client := eks.NewFromConfig(s.cfg, func(o *eks.Options) { o.Region = region })
	pages := eks.NewListClustersPaginator(client, &eks.ListClustersInput{})
	for pages.HasMorePages() {
		page, err := pages.NextPage(ctx)
		if err != nil {
			return err
		}
		for _, name := range page.Clusters {
			out, err := client.DescribeCluster(ctx, &eks.DescribeClusterInput{Name: &name})
			if err != nil {
				return err
			}
			cl := out.Cluster
			if cl == nil {
				continue
			}
			arn := aws.ToString(cl.Arn)
			s.asset(Asset{Type: "eks_cluster", ID: arn, Name: name, Region: region, Attributes: map[string]string{"version": aws.ToString(cl.Version)}})
			if vpc := cl.ResourcesVpcConfig; vpc != nil && vpc.EndpointPublicAccess {
				for _, cidr := range vpc.PublicAccessCidrs {
					if cidr != "0.0.0.0/0" && cidr != "::/0" {
						continue
					}
					s.finding(Finding{
						RuleID: "aws-eks-public-endpoint", Severity: SeverityMedium, Region: region, Resource: arn, ResourceType: "eks_cluster",
						Title: "Kubernetes control plane is open to the internet", Description: "The EKS API endpoint accepts connections from any address.",
						Remediation: "Limit the public endpoint to known addresses or use the private endpoint only.",
					})
				}
			}
			if len(cl.EncryptionConfig) == 0 {
				s.finding(Finding{
					RuleID: "aws-eks-no-customer-key", Severity: SeverityLow, Region: region, Resource: arn, ResourceType: "eks_cluster",
					Title: "Kubernetes secrets do not use your own KMS key", Description: "No customer managed KMS key protects this cluster's Kubernetes secrets.",
					Remediation: "Associate an encryption configuration with a customer managed KMS key.",
				})
			}
		}
	}
	return nil
}
