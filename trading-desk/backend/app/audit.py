"""Append-only, hash-chained audit log.

Each row stores sha256(prev_hash + canonical JSON of the row). Editing or deleting a
row breaks the chain, which /api/audit/verify detects.
"""
import asyncio
import hashlib
import json
from typing import Any

from sqlalchemy import select

from . import db
from .events import bus

GENESIS = "0" * 64
_lock = asyncio.Lock()


def _canonical(ts: str, actor: str, action: str, details: Any) -> str:
    return json.dumps({"ts": ts, "actor": actor, "action": action, "details": details},
                      sort_keys=True, default=str, separators=(",", ":"))


def compute_hash(prev_hash: str, ts: str, actor: str, action: str, details: Any) -> str:
    return hashlib.sha256((prev_hash + _canonical(ts, actor, action, details)).encode()).hexdigest()


def _ts_key(dt) -> str:
    # normalise so SQLite (naive) and Postgres (aware) round-trips hash identically
    return dt.replace(tzinfo=None).isoformat(timespec="microseconds")


async def record(actor: str, action: str, details: dict | None = None) -> None:
    details = json.loads(json.dumps(details or {}, default=str))
    async with _lock:
        async with db.session() as s:
            last = (await s.execute(select(db.AuditLog).order_by(db.AuditLog.id.desc()).limit(1))).scalar_one_or_none()
            prev = last.hash if last else GENESIS
            ts = db.utcnow()
            h = compute_hash(prev, _ts_key(ts), actor, action, details)
            row = db.AuditLog(ts=ts, actor=actor, action=action, details=details, prev_hash=prev, hash=h)
            s.add(row)
            await s.commit()
            await bus.publish("audit", {"id": row.id, "ts": ts, "actor": actor, "action": action, "details": details})


async def verify() -> dict:
    async with db.session() as s:
        rows = (await s.execute(select(db.AuditLog).order_by(db.AuditLog.id))).scalars().all()
    prev = GENESIS
    for r in rows:
        expect = compute_hash(prev, _ts_key(r.ts), r.actor, r.action, r.details)
        if r.prev_hash != prev or r.hash != expect:
            return {"ok": False, "entries": len(rows), "broken_at_id": r.id}
        prev = r.hash
    return {"ok": True, "entries": len(rows), "head": prev}
