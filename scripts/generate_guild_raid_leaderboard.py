#!/usr/bin/env python3
"""
Guild Raid Leaderboard Generator

Fetches top 100 guilds by level + SR raid leaderboards from the Wynncraft API,
collects all member guild raid data, and outputs a static JSON file for the web app.

Designed to run daily via GitHub Actions. Uses only Python stdlib.
"""

import json
import time
import os
import ssl
import urllib.request
import urllib.parse
import urllib.error
from collections import defaultdict
from datetime import datetime, timezone, timedelta
import glob

# SSL context for environments with missing CA bundle
_ssl_ctx = ssl.create_default_context()
_ssl_ctx.check_hostname = False
_ssl_ctx.verify_mode = ssl.CERT_NONE

BASE_URL = "https://api.wynncraft.com/v3"
TOP_N_GUILDS = 100
REQUEST_DELAY = 1.0  # 1 req/sec (~60/min, well under 120/min limit)

RAID_NAMES = {
    "The Canyon Colossus": "TCC",
    "Orphion's Nexus of Light": "NOL",
    "Nest of the Grootslangs": "NOTG",
    "The Nameless Anomaly": "TNA",
}

SR_LEADERBOARD_ENDPOINTS = {
    "TCC": "colossusSrPlayers",
    "NOL": "orphionSrPlayers",
    "NOTG": "grootslangSrPlayers",
    "TNA": "namelessSrPlayers",
}

_last_request = 0.0


def rate_limited_fetch(url: str) -> dict | None:
    """Fetch JSON from URL with rate limiting and retry on 429."""
    global _last_request
    now = time.monotonic()
    wait = REQUEST_DELAY - (now - _last_request)
    if wait > 0:
        time.sleep(wait)
    _last_request = time.monotonic()

    try:
        req = urllib.request.Request(url, headers={"User-Agent": "WynnExtrasBuilder/1.0"})
        with urllib.request.urlopen(req, timeout=15, context=_ssl_ctx) as resp:
            return json.loads(resp.read().decode())
    except urllib.error.HTTPError as e:
        if e.code == 429:
            retry_after = int(e.headers.get("Retry-After", 10))
            print(f"  Rate limited, waiting {retry_after}s...")
            time.sleep(retry_after)
            try:
                req = urllib.request.Request(url, headers={"User-Agent": "WynnExtrasBuilder/1.0"})
                with urllib.request.urlopen(req, timeout=15, context=_ssl_ctx) as resp:
                    return json.loads(resp.read().decode())
            except Exception:
                return None
        print(f"  HTTP {e.code} for {url}")
        return None
    except Exception as e:
        print(f"  Error fetching {url}: {e}")
        return None


def fetch_guild_list() -> list[dict]:
    """Fetch top guilds by level from the leaderboard endpoint."""
    print("Fetching guild leaderboard...")
    data = rate_limited_fetch(f"{BASE_URL}/leaderboards/guildLevel?resultLimit={TOP_N_GUILDS}")
    if not data:
        print("Failed to fetch guild leaderboard!")
        return []

    guilds = []
    for rank, info in data.items():
        if isinstance(info, dict) and "name" in info:
            guilds.append({
                "name": info["name"],
                "prefix": info.get("prefix", "???"),
                "level": info.get("level", 0),
            })

    guilds.sort(key=lambda g: g["level"], reverse=True)
    print(f"Got top {len(guilds)} guilds by level")
    return guilds


def extract_members_from_guild(guild_data: dict, guild_name: str, guild_prefix: str) -> list[dict]:
    """Extract all members and their guild raid data from a guild response."""
    members_section = guild_data.get("members", {})
    players = []

    for role in ["owner", "chief", "strategist", "captain", "recruiter", "recruit"]:
        role_members = members_section.get(role, {})
        if not isinstance(role_members, dict):
            continue
        for username, info in role_members.items():
            if not isinstance(info, dict):
                continue
            guild_raids = info.get("guildRaids", {})
            if not isinstance(guild_raids, dict):
                guild_raids = {}
            raid_list = guild_raids.get("list", {})
            if not isinstance(raid_list, dict):
                raid_list = {}
            total = guild_raids.get("total", 0)

            players.append({
                "username": username,
                "uuid": info.get("uuid", ""),
                "guild": guild_name,
                "guild_prefix": guild_prefix,
                "total_guild_raids": total,
                "raids": {
                    short: raid_list.get(full, 0)
                    for full, short in RAID_NAMES.items()
                },
            })

    return players


def fetch_guild_details(guild: dict) -> list[dict]:
    """Fetch a guild's full data and return its members' raid stats."""
    name = guild["name"]
    encoded = urllib.parse.quote(name, safe="")
    data = rate_limited_fetch(f"{BASE_URL}/guild/{encoded}")
    if not data:
        print(f"  Failed to fetch guild: {name}")
        return []
    return extract_members_from_guild(data, name, guild["prefix"])


def fetch_sr_leaderboards() -> dict[str, list[dict]]:
    """Fetch SR leaderboards for each raid type. Returns {raid: [{username, score}, ...]}."""
    sr_data = {}
    for raid, endpoint in SR_LEADERBOARD_ENDPOINTS.items():
        print(f"Fetching SR leaderboard for {raid}...")
        data = rate_limited_fetch(f"{BASE_URL}/leaderboards/{endpoint}?resultLimit=100")
        if not data:
            print(f"  Failed to fetch SR leaderboard for {raid}")
            sr_data[raid] = []
            continue
        entries = []
        for rank, info in data.items():
            if isinstance(info, dict) and "name" in info:
                entries.append({
                    "username": info["name"],
                    "uuid": info.get("uuid", ""),
                    "score": info.get("score", 0),
                })
        sr_data[raid] = entries
        print(f"  Got {len(entries)} SR entries for {raid}")
    return sr_data


def fetch_player_guild_raids(username: str, uuid: str = "") -> dict | None:
    """Fetch a player's profile to get their guild info. Falls back to UUID if name fails."""
    encoded = urllib.parse.quote(username, safe="")
    data = rate_limited_fetch(f"{BASE_URL}/player/{encoded}")
    if not data and uuid:
        data = rate_limited_fetch(f"{BASE_URL}/player/{uuid}")
    if not data:
        return None

    guild_info = data.get("guild", {})
    if not isinstance(guild_info, dict):
        guild_info = {}

    guild_raids = data.get("globalData", {}).get("raids", {})
    if not isinstance(guild_raids, dict):
        guild_raids = {}

    # The player endpoint doesn't have guildRaids directly - it's only on guild members.
    # We need to check if their guild data has raid info.
    # Actually, guildRaids is only available from the guild endpoint, not player endpoint.
    # So we need to fetch their guild if they're in one.
    guild_name = guild_info.get("name")
    guild_prefix = guild_info.get("prefix", "???")

    if guild_name:
        return {"guild": guild_name, "guild_prefix": guild_prefix}
    return None


def main():
    start_time = time.monotonic()

    # Step 1: Get top guilds by level
    top_guilds = fetch_guild_list()
    if not top_guilds:
        print("No guilds found, aborting.")
        return

    print(f"\nTop {len(top_guilds)} guilds by level (first 5):")
    for i, g in enumerate(top_guilds[:5], 1):
        print(f"  {i}. [{g['prefix']}] {g['name']} (Lv. {g['level']})")

    # Step 2: Fetch SR leaderboards
    sr_data = fetch_sr_leaderboards()

    # Collect SR players we might need to look up (dedupe by username)
    guild_names_set = {g["name"] for g in top_guilds}
    sr_players = {}  # username -> uuid
    for raid, entries in sr_data.items():
        for entry in entries:
            sr_players[entry["username"]] = entry.get("uuid", "")

    # Step 3: Fetch each guild's members
    print(f"\nFetching {len(top_guilds)} guild details...")
    all_players = []

    for i, guild in enumerate(top_guilds):
        members = fetch_guild_details(guild)
        all_players.extend(members)
        if (i + 1) % 10 == 0 or (i + 1) == len(top_guilds):
            print(f"  Fetched {i + 1}/{len(top_guilds)} guilds ({len(all_players)} players so far)")

    # Step 4: Identify SR leaderboard players NOT already in our data
    known_usernames = {p["username"].lower() for p in all_players}
    missing_sr_players = [(name, uuid) for name, uuid in sr_players.items() if name.lower() not in known_usernames]

    if missing_sr_players:
        print(f"\n{len(missing_sr_players)} SR leaderboard players not in top {TOP_N_GUILDS} guilds.")
        print("Fetching their guild data...")

        # We need to find their guilds first, then fetch those guilds
        guilds_to_fetch = {}
        for username, uuid in missing_sr_players:
            info = fetch_player_guild_raids(username, uuid)
            if info and info["guild"] and info["guild"] not in guild_names_set:
                guilds_to_fetch[info["guild"]] = info["guild_prefix"]

        # Fetch these additional guilds
        for guild_name, prefix in guilds_to_fetch.items():
            print(f"  Fetching extra guild: {guild_name}")
            encoded = urllib.parse.quote(guild_name, safe="")
            data = rate_limited_fetch(f"{BASE_URL}/guild/{encoded}")
            if data:
                members = extract_members_from_guild(data, guild_name, prefix)
                all_players.extend(members)
                guild_names_set.add(guild_name)

    # Step 5: Deduplicate players (by UUID, keep highest raid count)
    seen = {}
    for p in all_players:
        key = p["uuid"] or p["username"]
        if key not in seen or p["total_guild_raids"] > seen[key]["total_guild_raids"]:
            seen[key] = p
    unique_players = list(seen.values())

    # Sort by total guild raids
    unique_players.sort(key=lambda p: p["total_guild_raids"], reverse=True)
    active_players = [p for p in unique_players if p["total_guild_raids"] > 0]

    print(f"\n{len(unique_players)} unique players, {len(active_players)} with guild raids")

    # Step 6: Build output JSON

    # ALL leaderboard (top 200)
    all_leaderboard = []
    for p in active_players[:200]:
        all_leaderboard.append({
            "username": p["username"],
            "guild": p["guild"],
            "guild_prefix": p["guild_prefix"],
            "total": p["total_guild_raids"],
            "TCC": p["raids"]["TCC"],
            "NOL": p["raids"]["NOL"],
            "NOTG": p["raids"]["NOTG"],
            "TNA": p["raids"]["TNA"],
        })

    # Per-raid leaderboards (top 200 each)
    per_raid = {}
    for full_name, short in RAID_NAMES.items():
        sorted_by_raid = sorted(
            [p for p in unique_players if p["raids"].get(short, 0) > 0],
            key=lambda p: p["raids"][short],
            reverse=True,
        )
        per_raid[short] = [
            {
                "username": p["username"],
                "guild_prefix": p["guild_prefix"],
                "count": p["raids"][short],
            }
            for p in sorted_by_raid[:200]
        ]

    # Guild totals
    guild_totals_map = defaultdict(lambda: {"total": 0, "members": 0, "prefix": ""})
    for p in unique_players:
        gt = guild_totals_map[p["guild"]]
        gt["total"] += p["total_guild_raids"]
        gt["members"] += 1
        gt["prefix"] = p["guild_prefix"]

    guild_ranking = sorted(guild_totals_map.items(), key=lambda x: x[1]["total"], reverse=True)
    guild_totals = [
        {
            "name": name,
            "prefix": data["prefix"],
            "members": data["members"],
            "total": data["total"],
        }
        for name, data in guild_ranking[:100]
    ]

    # Step 7: Save daily snapshot and compute deltas
    data_dir = os.path.normpath(os.path.join(os.path.dirname(__file__), "..", "public", "data"))
    history_dir = os.path.join(data_dir, "leaderboard_history")
    os.makedirs(history_dir, exist_ok=True)

    # Build current snapshot: {username: {total, TCC, NOL, NOTG, TNA, guild, guild_prefix}}
    today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    current_snapshot = {}
    for p in unique_players:
        if p["total_guild_raids"] > 0:
            current_snapshot[p["username"]] = {
                "t": p["total_guild_raids"],
                "r": [p["raids"]["TCC"], p["raids"]["NOL"], p["raids"]["NOTG"], p["raids"]["TNA"]],
                "g": p["guild_prefix"],
                "gn": p["guild"],
            }

    # Save today's snapshot (overwrite if already exists today)
    snapshot_path = os.path.join(history_dir, f"{today}.json")
    with open(snapshot_path, "w") as f:
        json.dump(current_snapshot, f, separators=(",", ":"))
    print(f"\nSaved snapshot: {snapshot_path} ({os.path.getsize(snapshot_path) / 1024:.1f} KB)")

    # Clean up snapshots older than 31 days
    cutoff = (datetime.now(timezone.utc) - timedelta(days=31)).strftime("%Y-%m-%d")
    for old_file in glob.glob(os.path.join(history_dir, "*.json")):
        basename = os.path.splitext(os.path.basename(old_file))[0]
        if basename < cutoff:
            os.remove(old_file)
            print(f"  Removed old snapshot: {basename}")

    # Compute deltas for 1d, 7d, 30d
    delta_periods = {"1d": 1, "7d": 7, "30d": 30}
    delta_leaderboards = {}

    for period_name, days_ago in delta_periods.items():
        target_date = (datetime.now(timezone.utc) - timedelta(days=days_ago)).strftime("%Y-%m-%d")
        # Find closest snapshot on or before the target date
        snapshot_files = sorted(glob.glob(os.path.join(history_dir, "*.json")))
        old_snapshot_path = None
        for sf in snapshot_files:
            sf_date = os.path.splitext(os.path.basename(sf))[0]
            if sf_date <= target_date:
                old_snapshot_path = sf

        if not old_snapshot_path:
            print(f"  No snapshot found for {period_name} (need {target_date})")
            continue

        sf_date = os.path.splitext(os.path.basename(old_snapshot_path))[0]
        print(f"  Delta {period_name}: comparing vs {sf_date}")

        with open(old_snapshot_path) as f:
            old_snapshot = json.load(f)

        # Compute deltas
        deltas = []
        for username, cur in current_snapshot.items():
            old = old_snapshot.get(username)
            if not old:
                # New player since snapshot - their entire count is the delta
                dt = cur["t"]
                dr = cur["r"][:]
            else:
                dt = cur["t"] - old["t"]
                dr = [cur["r"][i] - old["r"][i] for i in range(4)]

            if dt > 0:
                deltas.append({
                    "username": username,
                    "guild": cur["gn"],
                    "guild_prefix": cur["g"],
                    "total": dt,
                    "TCC": dr[0],
                    "NOL": dr[1],
                    "NOTG": dr[2],
                    "TNA": dr[3],
                })

        deltas.sort(key=lambda x: x["total"], reverse=True)
        delta_leaderboards[period_name] = deltas[:200]
        print(f"    {len(deltas)} players with activity, top: {deltas[0]['username'] if deltas else 'n/a'} (+{deltas[0]['total'] if deltas else 0})")

    output = {
        "generated_at": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "guilds_scanned": len(top_guilds),
        "total_players": len(unique_players),
        "active_players": len(active_players),
        "leaderboards": {
            "ALL": all_leaderboard,
            "TCC": per_raid.get("TCC", []),
            "NOL": per_raid.get("NOL", []),
            "NOTG": per_raid.get("NOTG", []),
            "TNA": per_raid.get("TNA", []),
        },
        "delta_leaderboards": delta_leaderboards,
        "guild_totals": guild_totals,
    }

    # Write output
    output_path = os.path.join(data_dir, "guild_raid_leaderboard.json")
    os.makedirs(os.path.dirname(output_path), exist_ok=True)

    with open(output_path, "w") as f:
        json.dump(output, f, separators=(",", ":"))

    elapsed = time.monotonic() - start_time
    file_size = os.path.getsize(output_path)
    print(f"\nDone in {elapsed:.0f}s")
    print(f"Output: {output_path} ({file_size / 1024:.1f} KB)")
    print(f"  {len(all_leaderboard)} players in ALL leaderboard")
    print(f"  {len(guild_totals)} guilds in totals")
    print(f"  Delta periods: {list(delta_leaderboards.keys())}")


if __name__ == "__main__":
    main()
