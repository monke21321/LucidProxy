"""Runtime configuration. Every secret is read from server-side environment variables only."""
from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    # --- storage ---
    database_url: str = "sqlite+aiosqlite:///./trading_desk.db"

    # --- Claude (server side only; never sent to the browser) ---
    anthropic_api_key: str | None = None
    claude_model: str = "claude-opus-5-5"          # Head Trader + Judge
    claude_analyst_model: str = "claude-opus-5-5"  # analysts + optimizer narrative
    claude_effort: str = "medium"
    claude_max_calls_per_hour: int = 120           # hard budget across all agents
    claude_fallbacks: bool = True                  # server-side refusal fallbacks

    # --- security ---
    desk_admin_token: str | None = None            # if set, control endpoints require it
    cors_origins: str = "http://localhost:3000"

    # --- loops (seconds) ---
    discovery_interval: int = 90
    pipeline_interval: int = 15
    position_interval: int = 20
    equity_interval: int = 60
    optimizer_interval: int = 3600

    # --- paper portfolio ---
    starting_cash_usd: float = 10_000.0

    # --- execution realism (assumptions; tune to the venue you are modelling) ---
    fee_bps_pump_curve: float = 125.0     # pump.fun bonding curve trade fee (assumed)
    fee_bps_amm: float = 30.0             # PumpSwap / Raydium / Meteora style AMM fee (assumed)
    network_fee_usd: float = 0.05         # priority + base fee per tx, in USD (assumed)
    latency_slippage_bps: float = 50.0    # extra adverse move from data/fill delay
    max_pct_of_liquidity: float = 0.02    # never take more than 2% of pool liquidity

    # --- data sources (public endpoints) ---
    geckoterminal_base: str = "https://api.geckoterminal.com/api/v2"
    dexscreener_base: str = "https://api.dexscreener.com"
    rugcheck_base: str = "https://api.rugcheck.xyz/v1"
    fomo_api_url: str | None = None   # no public Fomo API is known; see README
    http_timeout: float = 15.0

    # --- restart behaviour ---
    resume_on_restart: bool = True   # restore the saved desk mode (RUNNING/PAUSED/EMERGENCY) after a restart


@lru_cache
def get_settings() -> Settings:
    return Settings()
