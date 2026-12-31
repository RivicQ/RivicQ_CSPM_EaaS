terraform {
  required_version = ">= 1.0"
}

provider "aws" {
  region = var.aws_region
}

resource "aws_db_instance" "cryptobom_staging" {
  engine                              = "postgres"
  instance_class                      = var.instance_class
  allocated_storage                   = var.allocated_storage
  db_name                             = var.db_name
  username                            = var.db_user
  password                            = var.db_password
  skip_final_snapshot                 = false
  final_snapshot_identifier           = "cryptobom-staging-final"
  publicly_accessible                 = false
  storage_encrypted                   = true
  backup_retention_period             = 7
  iam_database_authentication_enabled = true

  # Encrypting an existing unencrypted database replaces it. Restore an encrypted
  # snapshot copy first; this stops Terraform from deleting the old one.
  lifecycle {
    prevent_destroy = true
  }
}

output "db_endpoint" {
  value = aws_db_instance.cryptobom_staging.address
}
