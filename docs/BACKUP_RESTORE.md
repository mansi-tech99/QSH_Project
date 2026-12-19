# QSH Store — MongoDB Backup & Restore Runbook

Install MongoDB Database Tools (`mongodump` and `mongorestore`) on the backup host.

## Automated Daily Backups (Linux Cron)
1. Ensure `infra/scripts/backup-db.sh` is executable: `chmod +x infra/scripts/backup-db.sh`.
2. Add daily 02:00 AM IST cron job:
   ```cron
   0 2 * * * DATABASE_URL="mongodb://USER:PASSWORD@HOST:27017/qsh_store?replicaSet=rs0&authSource=admin" /opt/qsh-store/infra/scripts/backup-db.sh >> /var/log/qsh-backup.log 2>&1
   ```
3. Windows Server backups can use `infra/scripts/backup-db.ps1` via Task Scheduler.

## Restoring from Backup

The `--drop` option replaces collections in the target database. Confirm `DATABASE_URL` points to the intended database before running:

```bash
mongorestore --uri="$DATABASE_URL" --archive=/var/backups/qsh-store/qsh_store_YYYYMMDD_HHMMSS.archive.gz --gzip --drop
```
