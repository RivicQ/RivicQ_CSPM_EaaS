terraform {
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 5.0"
    }
  }
  required_version = ">= 1.5.0"
}

provider "aws" {
  region = var.aws_region
}

# Variables
variable "aws_region" {
  description = "AWS region"
  default     = "eu-central-1"
}

variable "environment" {
  description = "Environment name"
  default     = "production"
}

variable "project" {
  description = "Project name"
  default     = "cryptobom"
}

variable "access_log_bucket" {
  description = "Existing S3 bucket that receives access logs for the artifacts bucket. Keep it separate and allow logging.s3.amazonaws.com to write to it."
  type        = string
}

# VPC for CloudHSM
resource "aws_vpc" "cryptobom" {
  cidr_block           = "10.1.0.0/16"
  enable_dns_hostnames = true
  enable_dns_support   = true

  tags = {
    Name        = "${var.project}-vpc-${var.environment}"
    Environment = var.environment
    ManagedBy   = "terraform"
  }
}

resource "aws_subnet" "cryptobom_private" {
  count             = 2
  vpc_id            = aws_vpc.cryptobom.id
  cidr_block        = cidrsubnet("10.1.0.0/16", 8, count.index)
  availability_zone = data.aws_availability_zones.available.names[count.index]

  tags = {
    Name        = "${var.project}-private-${count.index}-${var.environment}"
    Environment = var.environment
  }
}

data "aws_availability_zones" "available" {
  state = "available"
}

# AWS CloudHSM Cluster
resource "aws_cloudhsm_v2_cluster" "cryptobom" {
  hsm_type   = "hsm1.medium"
  subnet_ids = aws_subnet.cryptobom_private[*].id

  tags = {
    Name        = "${var.project}-hsm-${var.environment}"
    Environment = var.environment
    ManagedBy   = "terraform"
    Compliance  = "fips-140-3"
  }
}

resource "aws_cloudhsm_v2_hsm" "cryptobom" {
  cluster_id        = aws_cloudhsm_v2_cluster.cryptobom.cluster_id
  subnet_id         = aws_subnet.cryptobom_private[0].id
  availability_zone = data.aws_availability_zones.available.names[0]
}

# AWS KMS Master Key
resource "aws_kms_key" "cryptobom_master" {
  description              = "CryptoBOM master encryption key"
  deletion_window_in_days  = 30
  enable_key_rotation      = true
  multi_region             = false
  customer_master_key_spec = "SYMMETRIC_DEFAULT"
  key_usage                = "ENCRYPT_DECRYPT"

  tags = {
    Name        = "${var.project}-kms-master-${var.environment}"
    Environment = var.environment
    ManagedBy   = "terraform"
  }
}

# CloudTrail and CloudWatch Logs can only use the key when its policy names them.
resource "aws_kms_key_policy" "cryptobom_master" {
  key_id = aws_kms_key.cryptobom_master.id
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Sid       = "AccountAdministration"
        Effect    = "Allow"
        Principal = { AWS = "arn:aws:iam::${data.aws_caller_identity.current.account_id}:root" }
        Action    = "kms:*"
        Resource  = "*"
      },
      {
        Sid       = "AuditTrail"
        Effect    = "Allow"
        Principal = { Service = "cloudtrail.amazonaws.com" }
        Action    = ["kms:GenerateDataKey*", "kms:DescribeKey"]
        Resource  = "*"
        Condition = { StringEquals = { "aws:SourceAccount" = data.aws_caller_identity.current.account_id } }
      },
      {
        Sid       = "AuditLogs"
        Effect    = "Allow"
        Principal = { Service = "logs.${var.aws_region}.amazonaws.com" }
        Action    = ["kms:Encrypt*", "kms:Decrypt*", "kms:ReEncrypt*", "kms:GenerateDataKey*", "kms:Describe*"]
        Resource  = "*"
        Condition = {
          ArnEquals = {
            "kms:EncryptionContext:aws:logs:arn" = "arn:aws:logs:${var.aws_region}:${data.aws_caller_identity.current.account_id}:log-group:/${var.project}/${var.environment}/cloudtrail"
          }
        }
      }
    ]
  })
}

resource "aws_kms_alias" "cryptobom_master" {
  name          = "alias/${var.project}-master-${var.environment}"
  target_key_id = aws_kms_key.cryptobom_master.key_id
}

# RDS PostgreSQL
resource "aws_db_subnet_group" "cryptobom" {
  name       = "${var.project}-db-subnet-${var.environment}"
  subnet_ids = aws_subnet.cryptobom_private[*].id

  tags = {
    Name        = "${var.project}-db-subnet-group"
    Environment = var.environment
  }
}

resource "aws_db_instance" "cryptobom" {
  identifier                          = "${var.project}-db-${var.environment}"
  engine                              = "postgres"
  engine_version                      = "15.4"
  instance_class                      = "db.t3.medium"
  allocated_storage                   = 20
  max_allocated_storage               = 100
  db_name                             = "cryptobom"
  username                            = "cryptobom_admin"
  manage_master_user_password         = true
  db_subnet_group_name                = aws_db_subnet_group.cryptobom.name
  storage_encrypted                   = true
  iam_database_authentication_enabled = true
  kms_key_id                          = aws_kms_key.cryptobom_master.arn
  backup_retention_period             = 7
  deletion_protection                 = var.environment == "production"
  skip_final_snapshot                 = false
  final_snapshot_identifier           = "${var.project}-db-final-${var.environment}"

  tags = {
    Name        = "${var.project}-db-${var.environment}"
    Environment = var.environment
    ManagedBy   = "terraform"
  }

  lifecycle {
    prevent_destroy = true
  }
}

# S3 Bucket for artifacts
resource "aws_s3_bucket" "cryptobom_artifacts" {
  bucket = "${var.project}-artifacts-${var.environment}-${data.aws_caller_identity.current.account_id}"

  tags = {
    Name        = "${var.project}-artifacts-${var.environment}"
    Environment = var.environment
    ManagedBy   = "terraform"
  }
}

resource "aws_s3_bucket_server_side_encryption_configuration" "cryptobom_artifacts" {
  bucket = aws_s3_bucket.cryptobom_artifacts.id

  rule {
    apply_server_side_encryption_by_default {
      sse_algorithm     = "aws:kms"
      kms_master_key_id = aws_kms_key.cryptobom_master.arn
    }
  }
}

resource "aws_s3_bucket_versioning" "cryptobom_artifacts" {
  bucket = aws_s3_bucket.cryptobom_artifacts.id
  versioning_configuration {
    status = "Enabled"
  }
}

resource "aws_s3_bucket_logging" "cryptobom_artifacts" {
  bucket        = aws_s3_bucket.cryptobom_artifacts.id
  target_bucket = var.access_log_bucket
  target_prefix = "${var.project}-artifacts-${var.environment}/"
}

resource "aws_s3_bucket_policy" "cloudtrail_delivery" {
  bucket = aws_s3_bucket.cryptobom_artifacts.id
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Sid       = "CloudTrailAclCheck"
        Effect    = "Allow"
        Principal = { Service = "cloudtrail.amazonaws.com" }
        Action    = "s3:GetBucketAcl"
        Resource  = aws_s3_bucket.cryptobom_artifacts.arn
        Condition = { StringEquals = { "aws:SourceArn" = local.audit_trail_arn } }
      },
      {
        Sid       = "CloudTrailWrite"
        Effect    = "Allow"
        Principal = { Service = "cloudtrail.amazonaws.com" }
        Action    = "s3:PutObject"
        Resource  = "${aws_s3_bucket.cryptobom_artifacts.arn}/cloudtrail/AWSLogs/${data.aws_caller_identity.current.account_id}/*"
        Condition = {
          StringEquals = {
            "aws:SourceArn" = local.audit_trail_arn
            "s3:x-amz-acl"  = "bucket-owner-full-control"
          }
        }
      }
    ]
  })
}

locals {
  audit_trail_arn = "arn:aws:cloudtrail:${var.aws_region}:${data.aws_caller_identity.current.account_id}:trail/${var.project}-audit-${var.environment}"
}

# CloudTrail for audit logging
resource "aws_cloudwatch_log_group" "cryptobom_audit" {
  name              = "/${var.project}/${var.environment}/cloudtrail"
  retention_in_days = 365
  kms_key_id        = aws_kms_key.cryptobom_master.arn

  depends_on = [aws_kms_key_policy.cryptobom_master]
}

resource "aws_iam_role" "cloudtrail_logs" {
  name = "${var.project}-cloudtrail-logs-${var.environment}"
  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect    = "Allow"
      Action    = "sts:AssumeRole"
      Principal = { Service = "cloudtrail.amazonaws.com" }
    }]
  })
}

resource "aws_iam_role_policy" "cloudtrail_logs" {
  name = "write-audit-logs"
  role = aws_iam_role.cloudtrail_logs.id
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect   = "Allow"
      Action   = ["logs:CreateLogStream", "logs:PutLogEvents"]
      Resource = "${aws_cloudwatch_log_group.cryptobom_audit.arn}:*"
    }]
  })
}

resource "aws_cloudtrail" "cryptobom_audit" {
  name                          = "${var.project}-audit-${var.environment}"
  s3_bucket_name                = aws_s3_bucket.cryptobom_artifacts.id
  s3_key_prefix                 = "cloudtrail"
  include_global_service_events = true
  is_multi_region_trail         = true
  enable_log_file_validation    = true
  kms_key_id                    = aws_kms_key.cryptobom_master.arn
  cloud_watch_logs_group_arn    = "${aws_cloudwatch_log_group.cryptobom_audit.arn}:*"
  cloud_watch_logs_role_arn     = aws_iam_role.cloudtrail_logs.arn

  depends_on = [aws_s3_bucket_policy.cloudtrail_delivery, aws_kms_key_policy.cryptobom_master]

  event_selector {
    read_write_type           = "All"
    include_management_events = true
  }

  tags = {
    Name        = "${var.project}-cloudtrail-${var.environment}"
    Environment = var.environment
    ManagedBy   = "terraform"
  }
}

data "aws_caller_identity" "current" {}

# Outputs
output "cloudhsm_cluster_id" {
  description = "CloudHSM cluster ID"
  value       = aws_cloudhsm_v2_cluster.cryptobom.cluster_id
}

output "kms_key_arn" {
  description = "KMS master key ARN"
  value       = aws_kms_key.cryptobom_master.arn
}

output "rds_endpoint" {
  description = "RDS PostgreSQL endpoint"
  value       = aws_db_instance.cryptobom.endpoint
  sensitive   = true
}
