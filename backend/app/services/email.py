"""
Email service – sends interview reminder emails via SMTP (TLS/STARTTLS).

Uses FastAPI BackgroundTasks for non-blocking delivery.
Gracefully skips sending when SMTP_USER is not configured (dev mode).
"""

import logging
import smtplib
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText
from datetime import datetime

from app.core.config import SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASSWORD, SMTP_FROM_NAME

logger = logging.getLogger(__name__)


def _build_interview_html(
    recipient_name: str,
    company_name: str,
    position_title: str,
    interview_date: datetime,
) -> str:
    """Return a polished HTML email for interview reminders."""
    formatted_date = interview_date.strftime("%A, %d %B %Y – %H:%M %Z")
    card_table_style = (
        "background:#1e293b;border-radius:16px;border:1px solid #334155;"
        "overflow:hidden;max-width:560px;width:100%;"
    )
    badge_label_style = (
        "color:#64748b;font-size:11px;font-weight:600;"
        "text-transform:uppercase;letter-spacing:0.5px;"
    )
    return f"""<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Interview Reminder</title>
</head>
<body style="margin:0;padding:0;background:#0f172a;font-family:'Segoe UI',Arial,sans-serif;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
    <tr>
      <td align="center" style="padding:40px 20px;">
        <table role="presentation" width="560" cellpadding="0" cellspacing="0"
               style="{card_table_style}">

          <!-- Header -->
          <tr>
            <td style="background:linear-gradient(135deg,#4f46e5,#7c3aed);padding:32px 40px;text-align:center;">
              <div style="font-size:28px;margin-bottom:8px;">📅</div>
              <h1 style="color:#fff;margin:0;font-size:22px;font-weight:700;letter-spacing:-0.5px;">
                Interview Reminder
              </h1>
              <p style="color:rgba(255,255,255,0.75);margin:8px 0 0;font-size:14px;">
                Smart Job Tracker
              </p>
            </td>
          </tr>

          <!-- Body -->
          <tr>
            <td style="padding:32px 40px;">
              <p style="color:#cbd5e1;font-size:15px;margin:0 0 20px;">
                Hi <strong style="color:#e2e8f0;">{recipient_name}</strong>,
              </p>
              <p style="color:#94a3b8;font-size:14px;line-height:1.6;margin:0 0 24px;">
                You have an upcoming interview scheduled. Here are the details:
              </p>

              <!-- Detail card -->
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0"
                     style="background:#0f172a;border-radius:12px;border:1px solid #334155;margin-bottom:24px;">
                <tr>
                  <td style="padding:20px 24px;">
                    <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
                      <tr>
                        <td style="padding:6px 0;">
                          <span style="{badge_label_style}">Company</span><br>
                          <span style="color:#e2e8f0;font-size:15px;font-weight:600;">{company_name}</span>
                        </td>
                      </tr>
                      <tr>
                        <td style="padding:6px 0;border-top:1px solid #1e293b;">
                          <span style="{badge_label_style}">Position</span><br>
                          <span style="color:#e2e8f0;font-size:14px;">{position_title}</span>
                        </td>
                      </tr>
                      <tr>
                        <td style="padding:6px 0;border-top:1px solid #1e293b;">
                          <span style="{badge_label_style}">Date & Time</span><br>
                          <span style="color:#818cf8;font-size:14px;font-weight:600;">{formatted_date}</span>
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>
              </table>

              <p style="color:#94a3b8;font-size:13px;line-height:1.6;margin:0 0 24px;">
                <strong style="color:#c7d2fe;">Tip:</strong> Review recent company news, prepare your
                STAR-method answers, and get good rest. You've got this!
              </p>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="background:#0f172a;padding:20px 40px;text-align:center;border-top:1px solid #1e293b;">
              <p style="color:#475569;font-size:12px;margin:0;">
                This reminder was sent by <strong>Smart Job Tracker</strong>.
              </p>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>"""


def send_interview_reminder_email(
    recipient_email: str,
    recipient_name: str,
    company_name: str,
    position_title: str,
    interview_date: datetime,
) -> None:
    """
    Synchronous email send – meant to be called inside a BackgroundTask thread.
    Silently skips if SMTP_USER is unconfigured (useful for local dev without email).
    """
    if not SMTP_USER or not SMTP_PASSWORD:
        logger.info(
            "SMTP_USER/PASSWORD not configured – skipping interview reminder email to %s",
            recipient_email,
        )
        return

    subject = f"Interview Reminder: {position_title} at {company_name}"
    html_body = _build_interview_html(recipient_name, company_name, position_title, interview_date)

    msg = MIMEMultipart("alternative")
    msg["Subject"] = subject
    msg["From"] = f"{SMTP_FROM_NAME} <{SMTP_USER}>"
    msg["To"] = recipient_email
    msg.attach(MIMEText(html_body, "html", "utf-8"))

    try:
        with smtplib.SMTP(SMTP_HOST, SMTP_PORT, timeout=15) as server:
            server.ehlo()
            server.starttls()
            server.ehlo()
            server.login(SMTP_USER, SMTP_PASSWORD)
            server.sendmail(SMTP_USER, [recipient_email], msg.as_string())
        logger.info(
            "Interview reminder sent to %s for %s @ %s",
            recipient_email,
            position_title,
            company_name,
        )
    except Exception as exc:
        logger.error("Failed to send interview reminder email: %s", exc)
