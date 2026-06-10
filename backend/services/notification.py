"""Email notification service for service/node status alerts."""
import smtplib
from email.mime.text import MIMEText
from email.mime.multipart import MIMEMultipart
from email.utils import formataddr
from typing import Optional, Tuple

from ..models.smtp_config import SmtpConfig


def _from_header(from_email: str, from_name: Optional[str]) -> str:
    """Build RFC 5322 From header; mail clients show `from_name` when set."""
    name = (from_name or "").strip()
    if name:
        return formataddr((name, from_email))
    return from_email


def _get_smtp_config(db) -> Optional[SmtpConfig]:
    """Get the SMTP config (single row, id=1)."""
    return db.query(SmtpConfig).filter(SmtpConfig.id == 1).first()


def send_notification_email(
    db,
    subject: str,
    body: str,
    smtp_config: Optional[SmtpConfig] = None,
) -> Tuple[bool, str]:
    """
    Send an email notification.
    Returns (success: bool, message: str).
    """
    config = smtp_config or _get_smtp_config(db)
    if not config:
        return False, "SMTP configuration not found. Please configure SMTP in Settings."

    to_list = [e.strip() for e in config.to_emails.split(",") if e.strip()]
    if not to_list:
        return False, "No recipient emails configured."

    try:
        msg = MIMEMultipart("alternative")
        msg["Subject"] = subject
        msg["From"] = _from_header(config.from_email, config.from_name)
        msg["To"] = ", ".join(to_list)

        msg.attach(MIMEText(body, "plain"))

        if config.use_ssl:
            server = smtplib.SMTP_SSL(config.host, config.port)
        else:
            server = smtplib.SMTP(config.host, config.port)
            if config.use_tls:
                server.starttls()

        if config.username and config.password:
            server.login(config.username, config.password)

        server.sendmail(config.from_email, to_list, msg.as_string())
        server.quit()
        return True, "Email sent successfully."
    except smtplib.SMTPAuthenticationError as e:
        return False, f"SMTP authentication failed: {str(e)}"
    except smtplib.SMTPException as e:
        return False, f"SMTP error: {str(e)}"
    except Exception as e:
        return False, str(e)


def test_smtp_connection(
    host: str,
    port: int,
    username: Optional[str],
    password: Optional[str],
    use_tls: bool = True,
    use_ssl: bool = False,
) -> Tuple[bool, str]:
    """
    Test SMTP connection without sending an email.
    Returns (success: bool, message: str).
    """
    try:
        if use_ssl:
            server = smtplib.SMTP_SSL(host, port)
        else:
            server = smtplib.SMTP(host, port)
            if use_tls:
                server.starttls()

        if username and password:
            server.login(username, password)

        server.quit()
        return True, "Connection successful. SMTP configuration is valid."
    except smtplib.SMTPAuthenticationError as e:
        return False, f"Authentication failed: {str(e)}"
    except smtplib.SMTPException as e:
        return False, f"SMTP error: {str(e)}"
    except Exception as e:
        return False, str(e)


def send_smtp_test_email(
    host: str,
    port: int,
    username: Optional[str],
    password: Optional[str],
    from_email: str,
    to_emails: str,
    use_tls: bool = True,
    use_ssl: bool = False,
    from_name: Optional[str] = None,
) -> Tuple[bool, str]:
    """
    Send a real test email to verify delivery.
    Returns (success: bool, message: str).
    """
    to_list = [e.strip() for e in to_emails.split(",") if e.strip()]
    if not to_list:
        return False, "No recipient emails configured."

    subject = "[DCS Services Monitor] SMTP Test"
    body = (
        "This is a test email from DCS Services Monitoring.\n\n"
        "If you received this message, your SMTP configuration is working correctly "
        "and alert emails will be delivered to your inbox when services go down or become unknown.\n\n"
        "— Eureka Services Monitoring"
    )

    try:
        msg = MIMEMultipart("alternative")
        msg["Subject"] = subject
        msg["From"] = _from_header(from_email, from_name)
        msg["To"] = ", ".join(to_list)
        msg.attach(MIMEText(body, "plain"))

        if use_ssl:
            server = smtplib.SMTP_SSL(host, port)
        else:
            server = smtplib.SMTP(host, port)
            if use_tls:
                server.starttls()

        if username and password:
            server.login(username, password)

        server.sendmail(from_email, to_list, msg.as_string())
        server.quit()
        return True, "Test email sent. Check your inbox to confirm delivery."
    except smtplib.SMTPAuthenticationError as e:
        return False, f"Authentication failed: {str(e)}"
    except smtplib.SMTPException as e:
        return False, f"SMTP error: {str(e)}"
    except Exception as e:
        return False, str(e)


def format_alert_email(
    alert_type: str,
    entity_name: str,
    status: str,
    node_name: Optional[str] = None,
    details: Optional[str] = None,
) -> Tuple[str, str]:
    """Format subject and body for an alert email."""
    subject = f"[Eureka Monitor] {alert_type}: {entity_name} is {status}"
    lines = [
        f"Alert: {alert_type}",
        "",
        f"Entity: {entity_name}",
        f"Status: {status}",
    ]
    if node_name:
        lines.append(f"Node/Cluster: {node_name}")
    if details:
        lines.append(f"Details: {details}")
    lines.extend(["", "— Eureka Services Monitoring"])
    body = "\n".join(lines)
    return subject, body
