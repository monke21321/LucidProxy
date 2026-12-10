"""Thin wrapper around the Anthropic SDK used by every agent.

- The API key is read from the server environment only.
- Calls are capped per hour so an overnight run cannot run away with spend.
- Any failure (no key, budget hit, refusal, API error) returns None and the agent falls back to its
  quantitative model, and says so in its report. Nothing is invented to fill the gap.
"""
import json
import logging
import time
from collections import deque
from typing import TypeVar

from pydantic import BaseModel

from ..config import get_settings

log = logging.getLogger("llm")
T = TypeVar("T", bound=BaseModel)


class LLM:
    def __init__(self) -> None:
        self.s = get_settings()
        self._calls: deque[float] = deque()
        self._client = None
        self.last_error: str | None = None
        self.total_calls = 0
        self.input_tokens = 0
        self.output_tokens = 0
        if self.s.anthropic_api_key:
            from anthropic import AsyncAnthropic
            self._client = AsyncAnthropic(api_key=self.s.anthropic_api_key)

    @property
    def enabled(self) -> bool:
        return self._client is not None

    def budget_left(self) -> int:
        now = time.time()
        while self._calls and now - self._calls[0] > 3600:
            self._calls.popleft()
        return self.s.claude_max_calls_per_hour - len(self._calls)

    def status(self) -> dict:
        return {"enabled": self.enabled, "model": self.s.claude_model, "analyst_model": self.s.claude_analyst_model,
                "calls_last_hour": len(self._calls), "hourly_budget": self.s.claude_max_calls_per_hour,
                "budget_left": self.budget_left(), "total_calls": self.total_calls,
                "input_tokens": self.input_tokens, "output_tokens": self.output_tokens, "last_error": self.last_error}

    async def structured(self, *, system: str, payload: dict, schema: type[T], senior: bool = False,
                         max_tokens: int = 4000) -> tuple[T | None, str | None]:
        """Returns (parsed, reason_if_none)."""
        if not self.enabled:
            return None, "Claude API key not configured"
        if self.budget_left() <= 0:
            return None, "Claude hourly call budget reached"
        self._calls.append(time.time())
        self.total_calls += 1
        model = self.s.claude_model if senior else self.s.claude_analyst_model
        kwargs = dict(
            model=model,
            max_tokens=max_tokens,
            system=system,
            messages=[{"role": "user", "content": json.dumps(payload, default=str)}],
            output_format=schema,
            output_config={"effort": self.s.claude_effort},
        )
        try:
            assert self._client is not None
            if self.s.claude_fallbacks:
                resp = await self._client.beta.messages.parse(
                    betas=["server-side-fallback-2026-07-01"], fallbacks="default", **kwargs)
            else:
                resp = await self._client.messages.parse(**kwargs)
            u = getattr(resp, "usage", None)
            if u is not None:
                self.input_tokens += getattr(u, "input_tokens", 0) or 0
                self.output_tokens += getattr(u, "output_tokens", 0) or 0
            if resp.stop_reason == "refusal":
                self.last_error = "model declined this request"
                return None, "Claude declined to answer"
            parsed = resp.parsed_output
            if parsed is None:
                self.last_error = f"no structured output (stop_reason={resp.stop_reason})"
                return None, self.last_error
            self.last_error = None
            return parsed, None
        except Exception as e:  # anthropic.APIError subclasses, network errors, validation errors
            self.last_error = f"{type(e).__name__}: {str(e)[:200]}"
            log.warning("Claude call failed: %s", self.last_error)
            return None, f"Claude call failed ({type(e).__name__})"


llm: LLM | None = None


def get_llm() -> LLM:
    global llm
    if llm is None:
        llm = LLM()
    return llm
