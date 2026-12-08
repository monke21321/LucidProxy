from . import db
from .events import bus


async def notify(kind: str, title: str, body: str | None = None, severity: str = "info") -> None:
    async with db.session() as s:
        n = db.Notification(kind=kind, title=title, body=body, severity=severity)
        s.add(n)
        await s.commit()
        await bus.publish("notification", {"id": n.id, "ts": n.ts, "kind": kind, "severity": severity,
                                           "title": title, "body": body, "read": False})
