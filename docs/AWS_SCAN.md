# Scan an AWS account

The Enterprise server can scan one AWS account per connector. The scan only
lists and describes settings. It changes nothing in AWS, and it never reads
object contents, database rows, secrets or key material.

## What it checks

| Service | Findings |
| --- | --- |
| KMS | Customer keys without rotation; RSA and elliptic-curve keys that a quantum computer could break |
| ACM | Expired certificates, certificates that expire within 30 days without renewal, 1024-bit RSA |
| Load balancers (ALB, NLB) | Plain HTTP open to the internet, TLS 1.1 and older |
| S3 | Public bucket policies, buckets without Block Public Access |
| RDS | Unencrypted storage, public addresses |
| EBS | Unencrypted volumes |
| Security groups | SSH, RDP and database ports open to everyone |
| EKS | Control plane open to everyone, no customer key for secrets |

Not covered: IAM users and policies, CloudTrail, Classic Load Balancers,
CloudFront, and the account-wide S3 public access block.

If a service cannot be read, the report is marked **Partial** and names it.

## Give read-only access

Use a new user with only the policy below. Never use root or administrator keys.

1. In RivicQ, open **Integrations > Add connector**, choose **AWS**, and press
   **Copy** next to **Read-only policy**.
2. In AWS, open <https://console.aws.amazon.com/iam/>, choose **Policies >
   Create policy**, choose **JSON**, replace the text with the copied policy,
   and choose **Next**. Name it `RivicQReadOnly` and choose **Create policy**.
3. Choose **Users > Create user**. Name it `rivicq-scanner`, leave console
   access off, and choose **Next**. Choose to attach policies directly, select
   `RivicQReadOnly`, choose **Next**, then **Create user**.
4. Open the user, then **Security credentials > Create access key**. AWS shows
   the secret once.
5. Paste both values into the RivicQ form, never into chat or email. Create the
   connector, press **Test**, then **Scan**.

To stop access, delete the access key in AWS.

KMS keys whose key policy does not delegate to IAM stay unreadable and appear as
denied checks.

When the RivicQ server itself runs in AWS, choose **IAM role** instead of a key.
The form shows the trust policy, with an external ID that is fixed per
workspace.

## Server settings

| Variable | Purpose |
| --- | --- |
| `RIVICQ_INTEGRATION_ENCRYPTION_KEY` | Required. 32-byte key that encrypts stored credentials. |
| `RIVICQ_AWS_ALLOW_SAME_ACCOUNT` | `true` lets a self-hosted server scan, by role, the account it runs in. Off by default. |
