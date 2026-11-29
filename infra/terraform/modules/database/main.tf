resource "aws_db_subnet_group" "this" {
  name       = "${var.project}-${var.environment}-db-subnets"
  subnet_ids = var.private_db_subnet_ids
  tags       = var.tags
}

resource "aws_db_parameter_group" "this" {
  name   = "${var.project}-${var.environment}-pg18-params"
  family = "postgres18"

  parameter {
    name  = "rds.force_ssl"
    value = "1"
  }

  parameter {
    name  = "log_min_duration_statement"
    value = "200"
  }

  tags = var.tags
}

resource "aws_db_instance" "this" {
  identifier                      = "${var.project}-${var.environment}-postgres"
  engine                          = "postgres"
  engine_version                  = "18"
  instance_class                  = var.instance_class
  allocated_storage               = var.allocated_storage_gb
  max_allocated_storage           = var.max_allocated_storage_gb
  storage_type                    = "gp3"
  storage_encrypted               = true
  db_name                         = var.db_name
  username                        = var.master_username
  manage_master_user_password     = true
  db_subnet_group_name            = aws_db_subnet_group.this.name
  vpc_security_group_ids          = [var.rds_security_group_id]
  parameter_group_name            = aws_db_parameter_group.this.name
  publicly_accessible             = false
  multi_az                        = var.multi_az
  backup_retention_period         = var.backup_retention_days
  backup_window                   = "21:00-22:00"
  maintenance_window              = "sun:22:30-sun:23:30"
  deletion_protection             = var.deletion_protection
  skip_final_snapshot             = var.environment == "staging" ? true : false
  final_snapshot_identifier       = var.environment == "staging" ? null : "${var.project}-${var.environment}-final"
  copy_tags_to_snapshot           = true
  enabled_cloudwatch_logs_exports = ["postgresql"]
  auto_minor_version_upgrade      = true

  tags = merge(var.tags, { Name = "${var.project}-${var.environment}-rds" })
}
