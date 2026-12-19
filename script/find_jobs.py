#!/usr/bin/env python3
"""Find today's new frontend vacancies from the configured job boards.

Listing rules run on every new posting; each role that passes is then checked
against its own job page (required skills, years, language). The dashboard is the memory of the shortlist: a run takes
its rules and the postings already judged from it when it starts, and reports what it found when it ends. The
dashboard starts the script with CRAWL_SERVER and CRAWL_TOKEN in its environment; without them nothing runs.
"""
import datetime
import http.client
import os
import sys
import time
import urllib.error

import crawl_api
import matching
import sources

# How long a reported role counts as reported before.
ROLE_MEMORY_DAYS = 90
DETAIL_REQUEST_PAUSE_SECONDS = 1
# Under the hour after which the dashboard counts an open run as dead (MAX_OPEN_RUN_MS in src/core/constants/limits.ts).
RUN_DEADLINE_SECONDS = 50 * 60
SERVER_VARIABLE = "CRAWL_SERVER"
TOKEN_VARIABLE = "CRAWL_TOKEN"


class RunFailed(Exception):
    """A run that stops before anything is reported; the message is the reason, for stderr and the run record."""


# What a board can fail with: a connection problem, or a page in a shape the readers do not expect.
NETWORK_ERRORS = (
    urllib.error.URLError, TimeoutError, http.client.HTTPException, ValueError, KeyError, TypeError, AttributeError, IndexError, OSError,
)
# What a run stops for: a rule that keeps it from reporting anything, or any of the board errors above.
RUN_ERRORS = (RunFailed, *NETWORK_ERRORS)


def enabled_sources(config):
    """The boards a run reads, in the order of SOURCES: every board not switched off in "disabled_boards"."""
    disabled = config.get("disabled_boards", [])
    unknown = [name for name in disabled if name not in sources.SOURCES]
    if unknown:
        raise RunFailed("the search rules switch off board(s) the script does not know: " + ", ".join(unknown))
    return {name: source for name, source in sources.SOURCES.items() if name not in disabled}


def load_exchange_rates(config, cached):
    """Today's central-bank rates (PLN per currency), and whether they are today's. Otherwise the last ones the dashboard kept."""
    try:
        table = sources.fetch_json(config["exchange_rates_url"])[0]
        return {rate["code"]: rate["mid"] for rate in table["rates"]}, True
    except NETWORK_ERRORS:
        return dict(cached), False


def representative_copy(copies, config):
    """Pick the copy of a role to show: remote first, then one with an office in an allowed hybrid city."""

    def distance_from_preferred(role):
        has_allowed_city = bool(set(role["cities"]) & set(config["hybrid_cities"]))
        return (role["work_mode"] != "remote", not has_allowed_city, role["id"])

    return min(copies, key=distance_from_preferred)


def past_deadline(deadline):
    return time.monotonic() >= deadline


def assess_role(source, role, config, today, unreadable_pages):
    """Check a role against its job page: (role, None) to list it, (None, reason) when it cannot be listed.
    A page in a shape the reader does not expect lists the role too, and adds its error name to unreadable_pages."""
    try:
        details = source["enrich"](role, config)
    except sources.ROW_ERRORS as error:
        role["notes"].append(f"job page not readable ({type(error).__name__})")
        unreadable_pages.append(type(error).__name__)
        return role, None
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


def assess_source(source_name, source, config, memory, is_first_run, today, deadline):
    """Return (matching roles, rejected roles with their reason, ids of judged postings, a short report on the board)."""
    listings, notes = source["listings"](config, is_first_run)
    groups = {}
    for listing in listings:
        if listing["id"] not in memory["postings"] and listing["id"] not in memory["dismissed"]:
            groups.setdefault(listing["role_key"], []).append(listing)
    board = {"name": source_name, "listings": len(listings), "fresh": sum(len(copies) for copies in groups.values()), "notes": notes}

    matches, rejected, listed_ids, rejected_ids = [], [], [], {}
    unreadable_pages, left_for_next_run = [], 0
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
        if past_deadline(deadline):
            left_for_next_run += 1
            continue
        if source.get("opens_job_page", True):
            time.sleep(DETAIL_REQUEST_PAUSE_SECONDS)
        assessment, reason = assess_role(source, role, config, today, unreadable_pages)
        if assessment is None:
            rejected.append((role, reason))
            rejected_ids.update({copy_id: reason for copy_id in role["ids"]})
            continue
        matches.append(assessment)
        listed_ids.extend(role["ids"])
    if unreadable_pages:
        errors = ", ".join(sorted(set(unreadable_pages)))
        board["notes"].append(f"{len(unreadable_pages)} job pages could not be read: {errors}")
    if left_for_next_run:
        board["notes"].append(f"stopped at the run deadline; {left_for_next_run} roles left for the next run")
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


def collect_new_roles(config, memory, is_first_run, today, deadline):
    """Run every enabled board; a board that cannot be read is reported without stopping the others."""
    roles, rejected, other_titles, unread_boards, boards = [], [], 0, [], []
    for source_name, source in enabled_sources(config).items():
        if past_deadline(deadline):
            unread_boards.append(f"{source_name}: not started, the run deadline had passed")
            continue
        try:
            board_roles, board_rejected, listed_ids, rejected_ids, board = assess_source(
                source_name, source, config, memory, is_first_run, today, deadline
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


def render_boards(boards):
    return "Boards read today: " + "; ".join(f"{board['name']}: {board['listings']} listings, {board['fresh']} new" for board in boards)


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


def drop_to_json(role, reason):
    return {
        "source": role["source"],
        "title": role["title"],
        "company": role["company"],
        "contracts": role["contracts"],
        "reason": reason,
        "url": role["url"],
    }


def run(start):
    """Search the enabled boards. Returns the headline, what the run found, and today's exchange rates when it got them.

    Raises RunFailed when a rule keeps the run from reporting anything.
    """
    rules = start["rules"]
    missing = [name for name in sources.SETTINGS_KEYS if name not in rules]
    if missing:
        raise RunFailed("the search rules lack the setting(s) " + ", ".join(missing))
    if not enabled_sources(rules):
        raise RunFailed("every board is switched off in disabled_boards")
    today = datetime.date.today()
    deadline = time.monotonic() + RUN_DEADLINE_SECONDS
    judged = start["memory"]
    # A role reported in the last ROLE_MEMORY_DAYS counts as reported before; an older one may be listed again.
    memory_cutoff = today - datetime.timedelta(days=ROLE_MEMORY_DAYS)
    # A copy, so the number judged this run can be counted as the growth of the memory.
    memory = {
        "postings": set(judged["postings"]),
        "identities": [role for role in judged["identities"] if datetime.date.fromisoformat(role["date"]) > memory_cutoff],
        "dismissed": dict(judged["dismissed"]),
    }
    known_postings, known_dismissed = set(memory["postings"]), set(memory["dismissed"])
    rates, has_todays_rates = load_exchange_rates(rules, start["exchangeRates"])
    settings = dict(rules, exchange_rates=rates)

    roles, rejected, other_titles, unread_boards, boards = collect_new_roles(settings, memory, start["isFirstRun"], today, deadline)
    if len(unread_boards) == len(enabled_sources(settings)):
        raise RunFailed("; ".join(unread_boards))
    checked_posting_count = len(memory["postings"]) - len(known_postings) + len(memory["dismissed"]) - len(known_dismissed)
    # Every role this run lists counts as reported, so that a later run does not list it again.
    memory["identities"].extend(dict(matching.identity_to_json(role["identity"]), date=today.isoformat()) for role in roles)

    for line in unread_boards:
        print("Could not read: " + line)
    for line in board_warnings(boards):
        print("Warning: " + line)
    print(render_boards(boards))
    if rejected:
        print(f"Filtered out today ({len(rejected)} frontend-titled roles; {other_titles} roles with other titles ignored):")
        for role, reason in rejected:
            print(f"- [{role['source']}] {role['title']} — {role['company']} — {reason}")
    if not roles:
        headline = f"No new matches. {checked_posting_count} new postings checked."
    else:
        stated, unstated = split_by_salary_disclosure(roles)
        headline = f"{len(stated)} new match{'es' if len(stated) != 1 else ''} and {len(unstated)} with no stated salary"
        print(headline)
        print("\n".join(summary_lines(role) for role in stated))
        if unstated:
            print("Salary not stated (not checked against the floor):")
            print("\n".join(summary_lines(role) for role in unstated))
    if unread_boards:
        headline += " Could not read: " + ", ".join(line.partition(":")[0] for line in unread_boards) + "."
    report = {
        "checked": checked_posting_count,
        "otherTitles": other_titles,
        "boards": boards,
        "unread": [{"board": line.partition(": ")[0], "reason": line.partition(": ")[2]} for line in unread_boards],
        "matches": [match_to_json(role) for role in roles],
        "rejected": [drop_to_json(role, reason) for role, reason in rejected],
        "postings": {
            "listed": sorted(memory["postings"] - known_postings),
            "dismissed": {posting_id: reason for posting_id, reason in memory["dismissed"].items() if posting_id not in known_dismissed},
        },
        "reportedRoles": [matching.identity_to_json(role["identity"]) for role in roles],
    }
    return headline, report, rates if has_todays_rates else None


def report_end(run_id, outcome, detail):
    """Tells the dashboard how a run ended. When it cannot be told, the reason is printed and the exit code is the run's own."""
    try:
        crawl_api.finish(run_id, outcome, detail)
    except crawl_api.CrawlRejected as error:
        print(f"The dashboard did not take the end of the run: {error}", file=sys.stderr)


def run_recorded():
    """One run, recorded by the dashboard when it starts and when it ends. Returns the exit code."""
    try:
        start = crawl_api.start(os.getpid(), datetime.date.today().isoformat())
    except crawl_api.CrawlRejected as error:
        print(f"Shortlist failed, nothing was changed: {error}", file=sys.stderr)
        return 1
    try:
        headline, report, rates = run(start)
    except RUN_ERRORS as error:
        reason = str(error) if isinstance(error, RunFailed) else f"{type(error).__name__}: {error}"
        report_end(start["runId"], "failed", reason)
        print(f"Shortlist failed, nothing was changed: {reason}", file=sys.stderr)
        return 1
    except KeyboardInterrupt:
        report_end(start["runId"], "interrupted", "stopped from the keyboard")
        return 130
    except Exception as error:
        report_end(start["runId"], "failed", f"{type(error).__name__}: {error}")
        raise
    try:
        crawl_api.finish(start["runId"], "ok", headline, report, rates)
    except crawl_api.CrawlRejected as error:
        print(f"The shortlist ran, but the dashboard did not take its report: {error}", file=sys.stderr)
        return 1
    return 0


def main():
    sys.stdout.reconfigure(line_buffering=True)
    server, token = os.environ.get(SERVER_VARIABLE), os.environ.get(TOKEN_VARIABLE)
    if not server or not token:
        print(
            f"Nothing was searched: the dashboard starts the shortlist and passes {SERVER_VARIABLE} and {TOKEN_VARIABLE} to it.",
            file=sys.stderr,
        )
        return 1
    crawl_api.configure(server, token)
    return run_recorded()


if __name__ == "__main__":
    sys.exit(main())
