#!/usr/bin/env python3
"""Write a daily shortlist of new frontend vacancies from the configured job boards.

Listing rules run on every new posting; each role that passes is then checked
against its own job page (required skills, years, language). Postings already
judged are skipped via state/seen.json; each day's result goes to YYYY-MM-DD.pdf and YYYY-MM-DD.json (what the
dashboard shows). The report they are written from is kept in seen.json for the current day only, so a later run
the same day updates that one PDF and that one JSON. One run at a time; how each went is recorded in state/runs.json.
"""
import argparse
import datetime
import fcntl
import http.client
import json
import os
import sys
import time
import urllib.error
from pathlib import Path

import matching
import report
import sources

# Folder layout: script/ holds this code, settings/ the config, state/ the memory, search-result/ a PDF and a JSON per day.
BASE_DIR = Path(__file__).resolve().parent.parent
ROLE_MEMORY_DAYS = 90
DETAIL_REQUEST_PAUSE_SECONDS = 1
RUNS_KEPT = 30
LOCK_NAME = "find_jobs.lock"
RUNS_NAME = "runs.json"


class RunFailed(Exception):
    """A run that stops before anything is written; the message is the reason, for stderr and the run record."""


# What a board can fail with: a connection problem, or a page in a shape the readers do not expect.
NETWORK_ERRORS = (
    urllib.error.URLError, TimeoutError, http.client.HTTPException, ValueError, KeyError, TypeError, AttributeError, IndexError, OSError,
)
# What a run stops for: a rule that keeps it from writing anything, or any of the board errors above.
RUN_ERRORS = (RunFailed, *NETWORK_ERRORS)
TABLE_HEADING = ["| Board | Salary | Role | Company | Mode | CV match | Notes | Link |", "|---|---|---|---|---|---|---|---|"]
DROP_HEADING = ["| Board | Role | Company | Salary | Why not |", "|---|---|---|---|---|"]


def load_seen(seen_path, today):
    """Return remembered posting ids, the roles reported in the last ROLE_MEMORY_DAYS and the postings judged not worth listing."""
    if not seen_path.exists():
        return [], [], {}, dict(EMPTY_DAY, date=today.isoformat())
    stored = json.loads(seen_path.read_text(encoding="utf-8"))
    memory_cutoff = today - datetime.timedelta(days=ROLE_MEMORY_DAYS)
    identities = stored.get("identities") or [stored_identity(role_key, date) for role_key, date in stored.get("roles", {}).items()]
    return (
        stored["postings"],
        [stored_role for stored_role in identities if datetime.date.fromisoformat(stored_role["date"]) > memory_cutoff],
        stored.get("dismissed", {}),
        day_report(stored, today),
    )


def stored_identity(role_key, date):
    """The identity of a role that an older run remembered under a "board:Company|title" key."""
    _, company_and_title = role_key.split(":", 1)
    company, title = company_and_title.split("|", 1)
    return dict(matching.identity_to_json(matching.role_identity(company, title)), date=date)


def save_json(path, data):
    """Write through a temporary file, so an interrupted run cannot leave a half-written file behind."""
    temporary = path.with_name(path.name + ".tmp")
    temporary.write_text(json.dumps(data, indent=1), encoding="utf-8")
    temporary.replace(path)


def now_text():
    return datetime.datetime.now().astimezone().isoformat(timespec="seconds")


def acquire_lock(state_dir):
    """The run lock as an open file, or None when another run holds it. The lock ends when the file is closed."""
    handle = os.open(state_dir / LOCK_NAME, os.O_CREAT | os.O_RDWR, 0o644)
    try:
        fcntl.flock(handle, fcntl.LOCK_EX | fcntl.LOCK_NB)
    except OSError:
        os.close(handle)
        return None
    return handle


def load_runs(state_dir):
    """The recorded runs, oldest first. A file that cannot be read is started again: the record must never keep the search from running."""
    path = state_dir / RUNS_NAME
    if not path.exists():
        return []
    try:
        runs = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        runs = None
    if not isinstance(runs, list):
        print(f"Warning: {RUNS_NAME} could not be read and is started again", file=sys.stderr)
        return []
    return [run for run in runs if isinstance(run, dict)]


def save_runs(state_dir, runs):
    """Write the records. A failure here is reported but does not fail the search."""
    try:
        save_json(state_dir / RUNS_NAME, runs)
    except OSError as error:
        print(f"Warning: {RUNS_NAME} could not be written: {error}", file=sys.stderr)


def open_run(state_dir, runs):
    """Start this run's record and return the records with it, newest last.

    Holding the lock proves no other run exists, so a record still "running" belongs to a process that is gone
    and is closed as interrupted. Its ended_at stays empty because nobody saw it end.
    """
    for run in runs:
        if run.get("outcome") == "running":
            run.update(outcome="interrupted", detail="the process was killed or the Mac was restarted")
    record = {"started_at": now_text(), "pid": os.getpid(), "ended_at": "", "outcome": "running", "detail": ""}
    runs = runs[-(RUNS_KEPT - 1):] + [record]
    save_runs(state_dir, runs)
    return runs, record


def close_run(state_dir, runs, record, outcome, detail):
    record.update(outcome=outcome, detail=detail, ended_at=now_text())
    save_runs(state_dir, runs)


def enabled_sources(config):
    """The boards a run reads, in the order of SOURCES: every board not switched off in "disabled_boards"."""
    disabled = config.get("disabled_boards", [])
    unknown = [name for name in disabled if name not in sources.SOURCES]
    if unknown:
        raise RunFailed("settings/config.json switches off board(s) the script does not know: " + ", ".join(unknown))
    return {name: source for name, source in sources.SOURCES.items() if name not in disabled}


def load_exchange_rates(state_dir, config):
    """Today's central-bank rates (PLN per currency), or the last saved ones if the bank's feed is unreachable."""
    saved_path = state_dir / "exchange_rates.json"
    try:
        table = sources.fetch_json(config["exchange_rates_url"])[0]
        rates = {rate["code"]: rate["mid"] for rate in table["rates"]}
    except NETWORK_ERRORS:
        return json.loads(saved_path.read_text(encoding="utf-8")) if saved_path.exists() else {}
    save_json(saved_path, rates)
    return rates


def representative_copy(copies, config):
    """Pick the copy of a role to show: remote first, then one with an office in an allowed hybrid city."""

    def distance_from_preferred(role):
        has_allowed_city = bool(set(role["cities"]) & set(config["hybrid_cities"]))
        return (role["work_mode"] != "remote", not has_allowed_city, role["id"])

    return min(copies, key=distance_from_preferred)


def assess_role(source, role, config, today):
    """Check a role against its job page: (role, None) to list it, (None, reason) when it cannot be listed."""
    try:
        details = source["enrich"](role, config)
    except NETWORK_ERRORS as error:
        role["notes"].append(f"details unavailable ({type(error).__name__})")
        return role, None
    if not matching.passes_seniority(role["seniorities"], config):
        role["notes"].append(f"board level: {', '.join(role['seniorities']) or 'not stated'}")
    role.update(work_mode=details.get("work_mode") or role["work_mode"], cities=details.get("cities") or role["cities"])
    role["closes_on"] = details.get("closes_on") or role["closes_on"]
    role["salary_from"] = details.get("salary_from") if details.get("salary_from") is not None else role["salary_from"]
    role["posted_on"] = details.get("posted_on") or role.get("posted_on")
    failure = matching.listing_failure(role, config, today)
    if failure:
        return None, failure[1]
    if matching.requires_excluded_language(details["languages"], config):
        listed = ", ".join(matching.excluded_languages_listed(details["languages"], config))
        return None, f"{listed} listed as required"
    other_language = matching.language_required_in_text(details["ad_text"], config)
    if other_language:
        return None, f"job page asks for another language: “{other_language}”"
    failure = matching.requirement_failure(role["title"], details["musts"], details["requirement_text"], config)
    if failure:
        return None, failure
    matched, missing = matching.assess_stack(details["musts"], role["title"], config)
    is_polish = matching.is_polish_text(details["ad_text"]) if details.get("ad_in_polish") is None else details["ad_in_polish"]
    if is_polish and config.get("reject_ads_in_polish", False):
        return None, "ad written in Polish"
    role["notes"] += details["notes"] + ["ad in Polish"] * is_polish
    role.update(contracts=details["contracts"], matched=matched, missing=missing, is_polish=is_polish)
    return role, None


def assess_source(source_name, source, config, memory, is_first_run, today):
    """Return (matching roles, rejected roles with their reason, ids of judged postings, a short report on the board)."""
    listings, notes = source["listings"](config, is_first_run)
    groups = {}
    for listing in listings:
        if listing["id"] not in memory["postings"] and listing["id"] not in memory["dismissed"]:
            groups.setdefault(listing["role_key"], []).append(listing)
    board = {"name": source_name, "listings": len(listings), "fresh": sum(len(copies) for copies in groups.values()), "notes": notes}

    matches, rejected, listed_ids, rejected_ids = [], [], [], {}
    for copies in groups.values():
        role = representative_copy(copies, config)
        failure = matching.role_failure(copies, config, today)
        if failure:
            rejected.append((role, failure[1]))
            rejected_ids.update({copy["id"]: failure[1] for copy in copies})
            continue
        passing = [copy for copy in copies if matching.listing_failure(copy, config, today) is None]
        role["ids"] = [copy["id"] for copy in passing]
        rejected_ids.update({copy["id"]: "another location" for copy in copies if copy["id"] not in role["ids"]})
        reported_on = matching.reported_before(role["identity"], memory["identities"])
        if reported_on:
            reason = f"already reported on {reported_on}"
            rejected.append((role, reason))
            rejected_ids.update({copy_id: reason for copy_id in role["ids"]})
            continue
        failure = listing_precheck_failure(role, config)
        if failure:
            rejected.append((role, failure))
            rejected_ids.update({copy_id: failure for copy_id in role["ids"]})
            continue
        time.sleep(DETAIL_REQUEST_PAUSE_SECONDS)
        assessment, reason = assess_role(source, role, config, today)
        if assessment is None:
            rejected.append((role, reason))
            rejected_ids.update({copy_id: reason for copy_id in role["ids"]})
            continue
        matches.append(assessment)
        listed_ids.extend(role["ids"])
    return matches, rejected, listed_ids, rejected_ids, board


def listing_precheck_failure(role, config):
    """What the listing itself already says against a role, before its job page is opened."""
    if matching.requires_excluded_language(role.get("languages") or [], config):
        listed = ", ".join(matching.excluded_languages_listed(role["languages"], config))
        return f"{listed} listed as required"
    return matching.stack_failure(role["musts"], role["title"], config)


def match_ratio(role):
    counted = len(role["matched"]) + len(role["missing"])
    return len(role["matched"]) / counted if counted else 0


def collect_new_roles(config, memory, is_first_run, today):
    """Run every enabled board; a board that cannot be read is reported without stopping the others."""
    roles, rejected, other_titles, unread_boards, boards = [], [], 0, [], []
    for source_name, source in enabled_sources(config).items():
        try:
            board_roles, board_rejected, listed_ids, rejected_ids, board = assess_source(
                source_name, source, config, memory, is_first_run, today
            )
        except NETWORK_ERRORS as error:
            unread_boards.append(f"{source_name}: {type(error).__name__}: {error}")
            continue
        expected = config["min_listings_expected"].get(source_name, 0)
        if board["listings"] < expected:
            board["notes"].insert(0, f"returned only {board['listings']} listings (at least {expected} expected); the site may have changed")
        memory["postings"].update(listed_ids)
        memory["dismissed"].update(rejected_ids)
        roles.extend(board_roles)
        rejected.extend(board_rejected)
        other_titles += sum(not matching.passes_title_rules(role["title"], config) for role, _ in board_rejected)
        boards.append(board)
    roles.sort(key=lambda role: (role["is_polish"], -match_ratio(role), -(role["salary_from"] or 0), role["source"]))
    # Only frontend-titled roles are worth a line: with eleven boards the rest would bury them.
    rejected = sorted(
        (item for item in rejected if matching.passes_title_rules(item[0]["title"], config)),
        key=lambda item: (item[0]["source"], item[0]["title"]),
    )
    return merge_copies(roles, config), rejected, other_titles, unread_boards, boards


def merge_copies(roles, config):
    """One entry per role: a role found on several boards is shown once, with a link for each board."""
    entries = []
    for role in roles:
        for entry in entries:
            if matching.same_role(entry["identity"], role["identity"]):
                entry["copies"].append(role)
                break
        else:
            entries.append({"identity": role["identity"], "copies": [role]})
    merged = []
    for entry in entries:
        copies = entry["copies"]
        representative = representative_copy(copies, config)
        role = dict(representative)
        role["other_copies"] = [copy for copy in copies if copy is not representative]
        role["ids"] = [copy_id for copy in copies for copy_id in copy["ids"]]
        merged.append(role)
    return merged


def split_by_salary_disclosure(roles):
    """Return (roles with a salary that clears the floor, roles with no stated salary)."""
    stated = [role for role in roles if role["salary_from"] is not None]
    return stated, [role for role in roles if role["salary_from"] is None]


def format_work_mode(role):
    if role["work_mode"] == "remote":
        return "remote"
    mode = role["work_mode"] or "on-site"
    return f"{mode}: {', '.join(role['cities'])}" if role["cities"] else mode


def format_salary(role):
    return "; ".join(role["contracts"]) or "salary not disclosed"


def format_match(role):
    counted = len(role["matched"]) + len(role["missing"])
    if not counted:
        return "unknown"
    ratio = f"{len(role['matched'])}/{counted}"
    return f"{ratio}; missing: {', '.join(role['missing'])}" if role["missing"] else ratio


def format_notes(role):
    return ", ".join(role["notes"])


def format_board(role):
    return ", ".join([role["source"]] + [copy["source"] for copy in role["other_copies"]])


def format_link(role):
    if not role["other_copies"]:
        return f"[open]({role['url']})"
    return " · ".join(f"[{copy['source']}]({copy['url']})" for copy in [role] + role["other_copies"])


def render_table(roles):
    lines = list(TABLE_HEADING)
    for role in roles:
        lines.append(
            "| {board} | {salary} | {title} | {company} | {mode} | {match} | {notes} | {link} |".format(
                board=format_board(role),
                salary=format_salary(role),
                title=role["title"].replace("|", "/"),
                company=role["company"].replace("|", "/"),
                mode=format_work_mode(role),
                match=format_match(role),
                notes=format_notes(role),
                link=format_link(role),
            )
        )
    return lines


def render_drops(rejected):
    lines = [f"## Filtered out today ({len(rejected)})", ""] + DROP_HEADING
    for role, reason in rejected:
        lines.append(
            "| {board} | {title} | {company} | {salary} | {reason} |".format(
                board=role["source"],
                title=role["title"].replace("|", "/"),
                company=role["company"].replace("|", "/"),
                salary=format_salary(role),
                reason=reason,
            )
        )
    return lines


def render_boards(boards):
    return "Boards read today: " + "; ".join(f"{board['name']}: {board['listings']} listings, {board['fresh']} new" for board in boards)


def render_boards_table(day):
    """One row per board: how many listings it returned, how many were new, and anything wrong with it."""
    lines = ["| Board | Listings read | New today | Note |", "|---|---|---|---|"]
    notes = {name.strip(): reason.strip() for name, _, reason in (line.partition(": ") for line in day["unread"])}
    for board in day["boards"]:
        if board["name"] in notes:
            continue
        lines.append(
            f"| {board['name']} | {board['listings']} | {board['fresh']} | {'; '.join(board['notes']) or 'ok'} |".replace(" | ok |", " |  |")
        )
    for name, reason in notes.items():
        lines.append(f"| {name} | could not be read |  | {reason} |")
    return lines


def board_warnings(boards):
    return [f"{board['name']}: {note}" for board in boards for note in board["notes"]]


def summary_lines(role):
    notes = f" ({format_notes(role)})" if role["notes"] else ""
    return (
        f"- [{format_board(role)}] {format_salary(role)} | {format_work_mode(role)} | CV match {format_match(role)}{notes}\n"
        f"  {role['title']} — {role['company']} — {' '.join([role['url']] + [copy['url'] for copy in role['other_copies']])}"
    )


def match_to_json(role):
    """A listed role as the day's report stores it: what is shown, and what tells it apart from other roles."""
    return {
        "source": role["source"],
        "title": role["title"],
        "company": role["company"],
        "work_mode": role["work_mode"],
        "cities": role["cities"],
        "contracts": role["contracts"],
        "matched": role["matched"],
        "missing": role["missing"],
        "notes": role["notes"],
        "salary_from": role["salary_from"],
        "is_polish": role["is_polish"],
        "seniorities": role["seniorities"],
        "posted_on": role["posted_on"].isoformat() if role.get("posted_on") else None,
        "links": [[copy["source"], copy["url"]] for copy in [role] + role["other_copies"]],
        "identity": matching.identity_to_json(role["identity"]),
    }


def match_from_json(stored):
    """A stored role in the shape the report and the summary read."""
    copies = [{"source": source, "url": url} for source, url in stored["links"]]
    role = {key: value for key, value in stored.items() if key not in ("links", "identity", "posted_on")}
    role.update(
        url=copies[0]["url"],
        other_copies=copies[1:],
        identity=matching.identity_from_json(stored["identity"]),
        posted_on=datetime.date.fromisoformat(stored["posted_on"]) if stored.get("posted_on") else None,
        closes_on=None,
        seniorities=stored.get("seniorities") or ["Senior"],
    )
    return role


def drop_to_json(role, reason):
    return {
        "source": role["source"],
        "title": role["title"],
        "company": role["company"],
        "contracts": role["contracts"],
        "reason": reason,
        "url": role["url"],
    }


EMPTY_DAY = {"first_run": False, "matches": [], "rejected": [], "other_titles": 0, "checked": 0, "boards": [], "warnings": [], "unread": [], "updated": ""}


def day_report(stored, today):
    """The report of the day being run: kept in seen.json and started again on a new day.

    It holds the matches and filtered-out roles found today and the latest board counts, so a later run the same
    day can update the one PDF instead of adding a second report.
    """
    report = stored.get("report") or {}
    return report if report.get("date") == today.isoformat() else dict(EMPTY_DAY, date=today.isoformat())


def update_day(day, roles, rejected, other_titles, checked_posting_count, boards, warnings, unread_boards, is_first_run, now):
    """Add this run's findings to the day's report and say whether the PDF needs writing.

    A role found again is not added twice; the board counts, warnings and unread boards describe the latest run.
    """
    stored = [match_from_json(entry) for entry in day["matches"]]
    new_roles = [role for role in roles if not any(matching.same_role(role["identity"], seen["identity"]) for seen in stored)]
    known = {(entry["source"], entry["title"], entry["company"], entry["reason"]) for entry in day["rejected"]}
    new_drops = [drop_to_json(role, reason) for role, reason in rejected if (role["source"], role["title"], role["company"], reason) not in known]
    read = {board["name"] for board in boards}
    order = list(sources.SOURCES)
    earlier = {board["name"]: board for board in day["boards"]}
    # "New" adds up over the day's runs; the listing count is the latest one.
    boards = [dict(board, fresh=board["fresh"] + earlier.get(board["name"], {}).get("fresh", 0)) for board in boards]
    day["matches"].extend(match_to_json(role) for role in new_roles)
    day["rejected"].extend(new_drops)
    day["first_run"] = day["first_run"] or is_first_run
    day["other_titles"] += other_titles
    day["checked"] += checked_posting_count
    day["boards"] = sorted([board for board in day["boards"] if board["name"] not in read] + boards, key=lambda board: order.index(board["name"]))
    day["warnings"] = warnings
    day["unread"] = unread_boards
    return new_roles, new_drops


def render_result(day, config, now):
    """One report for the whole day: every match found today, the roles filtered out today, the latest board counts."""
    roles = sorted(
        (match_from_json(entry) for entry in day["matches"]),
        key=lambda role: (role["is_polish"], -match_ratio(role), -(role["salary_from"] or 0), role["source"]),
    )
    stated, unstated = split_by_salary_disclosure(roles)
    rejected = [(entry, entry["reason"]) for entry in sorted(day["rejected"], key=lambda entry: (entry["source"], entry["title"]))]
    lines = [f"# Daily shortlist — {now.date().isoformat()}" + (" (first run: all currently open matches)" if day["first_run"] else ""), ""]
    if not stated and not unstated and not rejected:
        lines += [f"No new vacancies matched today ({day['checked']} new postings checked)."]
    if stated:
        lines += render_table(stated) + [""]
    if unstated:
        floor = matching.format_amount(config["salary_min_monthly"])
        lines += [f"## Salary not stated (not checked against the {floor} PLN floor)", ""] + render_table(unstated) + [""]
    if rejected:
        lines += render_drops(rejected) + [""]
    if day["other_titles"]:
        lines += [f"Another {day['other_titles']} roles with other titles were ignored.", ""]
    if day["boards"] or day["unread"]:
        lines += ["## Boards read today", ""] + render_boards_table(day) + [""]
    if day["updated"]:
        lines += [f"Last updated {now.date().isoformat()} at {day['updated']}."]
    return "\n".join(lines).rstrip() + "\n"


def write_pdf(text, pdf_path):
    """The day's report as a PDF; a failure here is reported but does not fail the search."""
    if report.write_pdf(text, pdf_path):
        print(f"PDF written to {pdf_path}")
    else:
        print(f"PDF could not be written ({pdf_path}): Chrome is missing or could not print it")


def write_day_file(day, results_dir):
    """The day's report as JSON beside its PDF; the dashboard reads these files."""
    save_json(results_dir / f"{day['date']}.json", day)


def rewrite_today_pdf(base_dir):
    """Write today's PDF and day file again from the report kept in seen.json."""
    today = datetime.date.today()
    seen_path = base_dir / "state" / "seen.json"
    if not seen_path.exists():
        print("Nothing has been searched yet, so there is no report to print.")
        return 1
    day = day_report(json.loads(seen_path.read_text(encoding="utf-8")), today)
    config = json.loads((base_dir / "settings" / "config.json").read_text(encoding="utf-8"))
    results_dir = base_dir / "search-result"
    results_dir.mkdir(exist_ok=True)
    write_day_file(day, results_dir)
    write_pdf(render_result(day, config, datetime.datetime.now()), results_dir / f"{today.isoformat()}.pdf")
    return 0


def run(base_dir):
    """Search the enabled boards and write the day's files. Returns the headline; raises RunFailed when nothing can be written."""
    config = json.loads((base_dir / "settings" / "config.json").read_text(encoding="utf-8"))
    missing = [name for name in sources.SETTINGS_KEYS if name not in config]
    if missing:
        raise RunFailed("settings/config.json lacks the setting(s) " + ", ".join(missing))
    if not enabled_sources(config):
        raise RunFailed("every board is switched off in disabled_boards in settings/config.json")
    today = datetime.date.today()
    state_dir = base_dir / "state"
    state_dir.mkdir(exist_ok=True)
    seen_path = state_dir / "seen.json"
    is_first_run = not seen_path.exists()
    posting_ids, identities, dismissed, day = load_seen(seen_path, today)
    # A copy, so the number judged this run can be counted as the growth of the memory.
    memory = {"postings": set(posting_ids), "identities": identities, "dismissed": dict(dismissed)}
    settings = dict(config, exchange_rates=load_exchange_rates(state_dir, config))

    roles, rejected, other_titles, unread_boards, boards = collect_new_roles(settings, memory, is_first_run, today)
    if len(unread_boards) == len(enabled_sources(config)):
        raise RunFailed("; ".join(unread_boards))
    warnings = board_warnings(boards)
    checked_posting_count = len(memory["postings"]) - len(posting_ids) + len(memory["dismissed"]) - len(dismissed)

    memory["identities"].extend(
        dict(matching.identity_to_json(role["identity"]), date=today.isoformat()) for role in roles
    )
    now = datetime.datetime.now()
    new_roles, new_drops = update_day(
        day, roles, rejected, other_titles, checked_posting_count, boards, warnings, unread_boards, is_first_run, now
    )
    results_dir = base_dir / "search-result"
    results_dir.mkdir(exist_ok=True)
    pdf_path = results_dir / f"{today.isoformat()}.pdf"
    written = bool(new_roles or new_drops or unread_boards or not pdf_path.exists())
    if written:
        day["updated"] = now.strftime("%H:%M")
    save_json(
        seen_path,
        {"postings": sorted(memory["postings"]), "identities": identities, "dismissed": memory["dismissed"], "report": day},
    )
    write_day_file(day, results_dir)
    if written:
        write_pdf(render_result(day, config, now), pdf_path)

    for line in unread_boards:
        print("Could not read: " + line)
    for line in warnings:
        print("Warning: " + line)
    print(render_boards(boards))
    if rejected:
        print(f"Filtered out today ({len(rejected)} frontend-titled roles; {other_titles} roles with other titles ignored):")
        for role, reason in rejected:
            print(f"- [{role['source']}] {role['title']} — {role['company']} — {reason}")
    if not new_roles:
        headline = f"No new matches. {checked_posting_count} new postings checked."
        state = "today's PDF left unchanged" if not written else "today's PDF updated"
        print(f"{headline} {state}")
    else:
        stated, unstated = split_by_salary_disclosure(new_roles)
        headline = f"{len(stated)} new match{'es' if len(stated) != 1 else ''} and {len(unstated)} with no stated salary"
        print(headline)
        print("\n".join(summary_lines(role) for role in stated))
        if unstated:
            print("Salary not stated (not checked against the floor):")
            print("\n".join(summary_lines(role) for role in unstated))
    if unread_boards:
        headline += " Could not read: " + ", ".join(line.partition(":")[0] for line in unread_boards) + "."
    return headline


def run_recorded(base_dir):
    """run() under the run lock, with a record of how it went in state/runs.json. Returns the exit code."""
    state_dir = base_dir / "state"
    state_dir.mkdir(exist_ok=True)
    lock = acquire_lock(state_dir)
    if lock is None:
        print("Shortlist skipped, nothing was changed: another run is still in progress.", file=sys.stderr)
        return 1
    try:
        runs, record = open_run(state_dir, load_runs(state_dir))
        try:
            headline = run(base_dir)
        except RUN_ERRORS as error:
            reason = str(error) if isinstance(error, RunFailed) else f"{type(error).__name__}: {error}"
            close_run(state_dir, runs, record, "failed", reason)
            print(f"Shortlist failed, nothing was changed: {reason}", file=sys.stderr)
            return 1
        except KeyboardInterrupt:
            close_run(state_dir, runs, record, "interrupted", "stopped from the keyboard")
            return 130
        except Exception as error:
            close_run(state_dir, runs, record, "failed", f"{type(error).__name__}: {error}")
            raise
        close_run(state_dir, runs, record, "ok", headline)
        return 0
    finally:
        os.close(lock)


def main():
    sys.stdout.reconfigure(line_buffering=True)
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--base-dir", type=Path, default=BASE_DIR, help="folder that holds settings, state and search-result")
    parser.add_argument("--pdf-only", action="store_true", help="only write today's PDF and JSON again from the report kept in seen.json; do not search")
    args = parser.parse_args()
    if args.pdf_only:
        return rewrite_today_pdf(args.base_dir)
    return run_recorded(args.base_dir)


if __name__ == "__main__":
    sys.exit(main())
