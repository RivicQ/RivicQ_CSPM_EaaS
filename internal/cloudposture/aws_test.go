package cloudposture

import (
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"net/url"
	"sort"
	"strings"
	"sync"
	"testing"
	"time"
)

const testAccount = "111122223333"

// fakeAWS answers every call the scanner makes and records it under its IAM
// action name, so a test can compare the calls with AWSReadOnlyPolicy.
type fakeAWS struct {
	mu     sync.Mutex
	calls  map[string]bool
	deny   map[string]bool
	policy string // public access block XML; empty means none is set
}

func (f *fakeAWS) action(r *http.Request, body string) string {
	// The signing scope names the service: .../20270102/us-east-1/kms/aws4_request
	service := ""
	if p := strings.Split(r.Header.Get("Authorization"), "/"); len(p) > 3 {
		service = p[3]
	}
	switch service {
	case "s3":
		switch q := r.URL.Query(); {
		case q.Has("publicAccessBlock"):
			return "s3:GetBucketPublicAccessBlock"
		case q.Has("policyStatus"):
			return "s3:GetBucketPolicyStatus"
		case q.Has("location"):
			return "s3:GetBucketLocation"
		default:
			return "s3:ListAllMyBuckets"
		}
	case "eks":
		if r.URL.Path == "/clusters" {
			return "eks:ListClusters"
		}
		return "eks:DescribeCluster"
	}
	if target := r.Header.Get("X-Amz-Target"); target != "" {
		return service + ":" + target[strings.LastIndex(target, ".")+1:]
	}
	form, _ := url.ParseQuery(body)
	return service + ":" + form.Get("Action")
}

func (f *fakeAWS) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	raw, _ := io.ReadAll(r.Body)
	action := f.action(r, string(raw))
	f.mu.Lock()
	f.calls[action] = true
	denied := f.deny[action]
	f.mu.Unlock()

	service := strings.SplitN(action, ":", 2)[0]
	if denied {
		if service == "kms" || service == "acm" || service == "eks" {
			w.Header().Set("X-Amzn-Errortype", "AccessDeniedException")
		}
		w.WriteHeader(http.StatusForbidden)
		switch service {
		case "kms", "acm", "eks":
			_, _ = io.WriteString(w, `{"__type":"AccessDeniedException","message":"no"}`)
		case "ec2":
			_, _ = io.WriteString(w, `<Response><Errors><Error><Code>UnauthorizedOperation</Code><Message>no</Message></Error></Errors></Response>`)
		case "s3":
			_, _ = io.WriteString(w, `<Error><Code>AccessDenied</Code><Message>no</Message></Error>`)
		default:
			_, _ = io.WriteString(w, `<ErrorResponse><Error><Code>AccessDenied</Code><Message>no</Message></Error></ErrorResponse>`)
		}
		return
	}
	query := func(inner string) {
		op := strings.SplitN(action, ":", 2)[1]
		_, _ = fmt.Fprintf(w, "<%sResponse><%sResult>%s</%sResult></%sResponse>", op, op, inner, op, op)
	}
	ec2 := func(inner string) { _, _ = io.WriteString(w, "<Response>"+inner+"</Response>") }

	switch action {
	case "sts:GetCallerIdentity":
		query("<Account>" + testAccount + "</Account>")
	case "s3:ListAllMyBuckets":
		_, _ = io.WriteString(w, `<ListAllMyBucketsResult><Buckets><Bucket><Name>open-data</Name></Bucket></Buckets></ListAllMyBucketsResult>`)
	case "s3:GetBucketLocation":
		_, _ = io.WriteString(w, `<LocationConstraint>eu-west-1</LocationConstraint>`)
	case "s3:GetBucketPublicAccessBlock":
		if f.policy == "" {
			w.WriteHeader(http.StatusNotFound)
			_, _ = io.WriteString(w, `<Error><Code>NoSuchPublicAccessBlockConfiguration</Code></Error>`)
			return
		}
		_, _ = io.WriteString(w, f.policy)
	case "s3:GetBucketPolicyStatus":
		_, _ = io.WriteString(w, `<PolicyStatus><IsPublic>true</IsPublic></PolicyStatus>`)
	case "ec2:DescribeRegions":
		ec2(`<regionInfo><item><regionName>eu-west-1</regionName></item></regionInfo>`)
	case "ec2:DescribeVolumes":
		ec2(`<volumeSet><item><volumeId>vol-plain</volumeId><encrypted>false</encrypted></item><item><volumeId>vol-ok</volumeId><encrypted>true</encrypted></item></volumeSet>`)
	case "ec2:DescribeSecurityGroups":
		ec2(`<securityGroupInfo><item><groupId>sg-open</groupId><ipPermissions><item><ipProtocol>tcp</ipProtocol><fromPort>20</fromPort><toPort>25</toPort><ipRanges><item><cidrIp>0.0.0.0/0</cidrIp></item></ipRanges></item></ipPermissions></item><item><groupId>sg-web</groupId><ipPermissions><item><ipProtocol>tcp</ipProtocol><fromPort>443</fromPort><toPort>443</toPort><ipRanges><item><cidrIp>0.0.0.0/0</cidrIp></item></ipRanges></item></ipPermissions></item></securityGroupInfo>`)
	case "kms:ListKeys":
		_, _ = io.WriteString(w, `{"Keys":[{"KeyId":"sym"},{"KeyId":"rsa"},{"KeyId":"pqc"}]}`)
	case "kms:DescribeKey":
		var in struct{ KeyId string }
		_ = json.Unmarshal(raw, &in)
		spec := map[string]string{"sym": "SYMMETRIC_DEFAULT", "rsa": "RSA_2048", "pqc": "ML_DSA_65"}[in.KeyId]
		_, _ = fmt.Fprintf(w, `{"KeyMetadata":{"KeyId":%q,"Arn":"arn:aws:kms:eu-west-1:1:key/%s","Enabled":true,"KeyManager":"CUSTOMER","Origin":"AWS_KMS","KeySpec":%q}}`, in.KeyId, in.KeyId, spec)
	case "kms:GetKeyRotationStatus":
		_, _ = io.WriteString(w, `{"KeyRotationEnabled":false}`)
	case "acm:ListCertificates":
		_, _ = fmt.Fprintf(w, `{"CertificateSummaryList":[{"CertificateArn":"arn:cert","DomainName":"old.example","KeyAlgorithm":"RSA_1024","InUse":true,"NotAfter":%d}]}`, time.Now().Add(-time.Hour).Unix())
	case "elasticloadbalancing:DescribeLoadBalancers":
		query(`<LoadBalancers><member><LoadBalancerArn>arn:lb</LoadBalancerArn><LoadBalancerName>web</LoadBalancerName><Scheme>internet-facing</Scheme><Type>application</Type></member></LoadBalancers>`)
	case "elasticloadbalancing:DescribeListeners":
		query(`<Listeners><member><ListenerArn>arn:l80</ListenerArn><Port>80</Port><Protocol>HTTP</Protocol></member><member><ListenerArn>arn:l443</ListenerArn><Port>443</Port><Protocol>HTTPS</Protocol><SslPolicy>old</SslPolicy></member></Listeners>`)
	case "elasticloadbalancing:DescribeSSLPolicies":
		query(`<SslPolicies><member><Name>old</Name><SslProtocols><member>TLSv1</member><member>TLSv1.2</member></SslProtocols></member></SslPolicies>`)
	case "rds:DescribeDBInstances":
		query(`<DBInstances><DBInstance><DBInstanceArn>arn:db</DBInstanceArn><StorageEncrypted>false</StorageEncrypted><PubliclyAccessible>true</PubliclyAccessible></DBInstance></DBInstances>`)
	case "eks:ListClusters":
		_, _ = io.WriteString(w, `{"clusters":["prod"]}`)
	case "eks:DescribeCluster":
		_, _ = io.WriteString(w, `{"cluster":{"arn":"arn:eks","resourcesVpcConfig":{"endpointPublicAccess":true,"publicAccessCidrs":["0.0.0.0/0"]}}}`)
	default:
		http.Error(w, "unexpected call "+action, http.StatusNotImplemented)
	}
}

func scanFake(t *testing.T, f *fakeAWS) *Report {
	t.Helper()
	f.calls = map[string]bool{}
	srv := httptest.NewServer(f)
	defer srv.Close()
	r, err := ScanAWS(context.Background(), AWSConfig{
		AccessKeyID: "AKIAIOSFODNN7EXAMPLE", SecretAccessKey: "test", endpoint: srv.URL,
	})
	if err != nil {
		t.Fatal(err)
	}
	return r
}

func rules(r *Report) map[string]bool {
	out := map[string]bool{}
	for _, f := range r.Findings {
		out[f.RuleID+" "+f.Resource] = true
	}
	return out
}

func TestScanAWSFindings(t *testing.T) {
	r := scanFake(t, &fakeAWS{})
	if r.Status != StatusComplete || r.Account != testAccount {
		t.Fatalf("status = %s, account = %s, checks = %+v", r.Status, r.Account, r.Checks)
	}
	want := []string{
		"aws-s3-public-policy arn:aws:s3:::open-data",
		"aws-ebs-unencrypted vol-plain",
		"aws-sg-open-admin-port sg-open",
		"aws-kms-rotation-disabled arn:aws:kms:eu-west-1:1:key/sym",
		"aws-kms-quantum-vulnerable-key arn:aws:kms:eu-west-1:1:key/rsa",
		"aws-acm-expired arn:cert",
		"aws-acm-weak-key arn:cert",
		"aws-elb-plain-http arn:l80",
		"aws-elb-legacy-tls arn:l443",
		"aws-rds-unencrypted arn:db",
		"aws-rds-public arn:db",
		"aws-eks-public-endpoint arn:eks",
		"aws-eks-no-customer-key arn:eks",
	}
	got := rules(r)
	for _, w := range want {
		if !got[w] {
			t.Errorf("missing finding %s", w)
		}
		delete(got, w)
	}
	if len(got) != 0 {
		t.Errorf("unexpected findings: %v", got)
	}
}

func TestScanAWSBlockedBucketIsClean(t *testing.T) {
	r := scanFake(t, &fakeAWS{policy: `<PublicAccessBlockConfiguration><BlockPublicAcls>true</BlockPublicAcls><IgnorePublicAcls>true</IgnorePublicAcls><BlockPublicPolicy>true</BlockPublicPolicy><RestrictPublicBuckets>true</RestrictPublicBuckets></PublicAccessBlockConfiguration>`})
	for rule := range rules(r) {
		if strings.HasPrefix(rule, "aws-s3") {
			t.Errorf("unexpected %s", rule)
		}
	}
}

// The policy customers attach must match the calls the scanner makes: a missing
// action breaks a check, an extra one asks for access that is not needed.
func TestAWSReadOnlyPolicyMatchesCalls(t *testing.T) {
	f := &fakeAWS{}
	scanFake(t, f)
	delete(f.calls, "sts:GetCallerIdentity") // needs no permission
	var policy struct{ Statement []struct{ Action []string } }
	if err := json.Unmarshal([]byte(AWSReadOnlyPolicy), &policy); err != nil {
		t.Fatal(err)
	}
	var called []string
	for c := range f.calls {
		called = append(called, c)
	}
	sort.Strings(called)
	allowed := policy.Statement[0].Action
	sort.Strings(allowed)
	if strings.Join(called, ",") != strings.Join(allowed, ",") {
		t.Errorf("calls  %v\npolicy %v", called, allowed)
	}
}

func TestScanAWSDeniedServicesMakeReportPartial(t *testing.T) {
	r := scanFake(t, &fakeAWS{deny: map[string]bool{
		"kms:ListKeys": true, "ec2:DescribeVolumes": true, "rds:DescribeDBInstances": true, "s3:GetBucketPublicAccessBlock": true,
	}})
	if r.Status != StatusPartial || r.Summary.ChecksFailed != 4 || !r.Readable() {
		t.Fatalf("status = %s, failed = %d, readable = %v", r.Status, r.Summary.ChecksFailed, r.Readable())
	}
	denied := 0
	for _, c := range r.Checks {
		if c.Status == CheckDenied {
			denied++
		}
	}
	if denied != 4 {
		t.Errorf("denied checks = %d, want 4: %+v", denied, r.Checks)
	}
}

func TestAWSConfigValidate(t *testing.T) {
	key := AWSConfig{AccessKeyID: "AKIAIOSFODNN7EXAMPLE", SecretAccessKey: "x"}
	role := AWSConfig{RoleARN: "arn:aws:iam::111122223333:role/RivicQReadOnly", ExternalID: "e"}
	with := func(c AWSConfig, f func(*AWSConfig)) AWSConfig { f(&c); return c }
	for name, tc := range map[string]struct {
		cfg AWSConfig
		ok  bool
	}{
		"key":              {key, true},
		"role":             {role, true},
		"key no secret":    {with(key, func(c *AWSConfig) { c.SecretAccessKey = "" }), false},
		"temporary key":    {with(key, func(c *AWSConfig) { c.AccessKeyID = "ASIAIOSFODNN7EXAMPLE" }), false},
		"role no external": {with(role, func(c *AWSConfig) { c.ExternalID = "" }), false},
		"user arn":         {with(role, func(c *AWSConfig) { c.RoleARN = "arn:aws:iam::111122223333:user/x" }), false},
		"both":             {with(role, func(c *AWSConfig) { c.AccessKeyID = key.AccessKeyID }), false},
		"bad region":       {with(key, func(c *AWSConfig) { c.Regions = []string{"evil.example/"} }), false},
	} {
		if err := tc.cfg.Validate(); (err == nil) != tc.ok {
			t.Errorf("%s: err = %v", name, err)
		}
	}
}

// A tenant must not reach roles in the account that runs the server.
func TestAssumeRoleRefusesServerAccount(t *testing.T) {
	t.Setenv("AWS_ACCESS_KEY_ID", "AKIAIOSFODNN7EXAMPLE")
	t.Setenv("AWS_SECRET_ACCESS_KEY", "test")
	t.Setenv(EnvAllowSameAccount, "")
	srv := httptest.NewServer(&fakeAWS{calls: map[string]bool{}})
	defer srv.Close()
	_, err := VerifyAWS(context.Background(), AWSConfig{
		RoleARN: "arn:aws:iam::" + testAccount + ":role/Internal", ExternalID: "e", endpoint: srv.URL,
	})
	if err == nil || !strings.Contains(err.Error(), EnvAllowSameAccount) {
		t.Fatalf("err = %v", err)
	}
}
