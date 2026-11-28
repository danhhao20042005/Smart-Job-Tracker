# Week 6 setup

## Database

The backend container runs `alembic upgrade head` before Uvicorn starts. To apply the migration locally, run from `backend`:

```powershell
python -m alembic upgrade head
```

The migration adds tailored resumes, candidate/recruiter roles, the `INVITED` job status, Open to Work, and Telegram account fields.

## Resume builder

Attach a PDF/DOC/DOCX CV to a job and put the job description in that job's Notes field. Open **Resume Builder** from the job list, generate the tailored content, edit it in the left panel, and save before printing. Choose **Save as PDF** in the browser print dialog for an ATS-friendly PDF.

## Telegram bot

Set these backend environment variables:

- `TELEGRAM_BOT_TOKEN`: token from BotFather.
- `TELEGRAM_BOT_USERNAME`: bot username without `@`.
- `TELEGRAM_WEBHOOK_SECRET`: a random secret shared with Telegram.
- `TELEGRAM_REMINDER_POLL_SECONDS`: scheduler poll interval, defaults to 300 seconds.

Configure Telegram to send updates to the public HTTPS endpoint `/api/v1/telegram/webhook`. For example, call Bot API `setWebhook` with that URL and set `secret_token` to the same `TELEGRAM_WEBHOOK_SECRET`. Redis stores one-time link codes for five minutes and deduplicates reminders across backend workers. The scheduler sends interview reminders shortly before the 24-hour and 1-hour marks. Bot commands are `/start <code>`, `/upcoming`, and `/stats`.

## Recruiter accounts

New users select Candidate or Recruiter during sign-up. Candidates can toggle Open to Work in **Dashboard → Thông báo & hồ sơ**. Recruiters can search anonymized profiles at `/recruiter/talent-pool` and send an invitation; this creates an `INVITED` job card in the candidate's account. Contact details are not included in talent-pool responses.
