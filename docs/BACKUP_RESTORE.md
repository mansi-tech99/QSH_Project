# QSH Store — PostgreSQL Backup & Restore Runbook

## Automated Daily Backups (Linux Cron)
1. Ensure `infra/scripts/backup-db.sh` is executable: `chmod +x infra/scripts/backup-db.sh`.
2. Add daily 02:00 AM IST cron job:
   ```cron
   0 2 * * * DATABASE_URL="postgresql://qsh_user:PASSWORD@localhost:5432/qsh_store" /opt/qsh-store/infra/scripts/backup-db.sh >> /var/log/qsh-backup.log 2>&1
   ```
3. Windows Server backups can use `infra/scripts/backup-db.ps1` via Task Scheduler.

## Restoring from Backup
```bash
gunzip -c /var/backups/qsh-store/qsh_store_YYYYMMDD_HHMMSS.sql.gz | psql "$DATABASE_URL"
```
