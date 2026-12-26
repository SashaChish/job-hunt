#!/usr/bin/env python3
"""Find today's new vacancies of the looked-for role on the configured job boards.

Listing rules run on every new posting; each role that passes is then checked
against its own job page (required skills, years, language). The dashboard is the memory of the shortlist: a run takes
its rules and the postings already judged from it when it starts, and reports what it found when it ends. The
dashboard opens the record of the run and starts the script with CRAWL_SERVER, CRAWL_TOKEN, CRAWL_RUN_ID and
CRAWL_RUN_LEASE in its environment; without them nothing runs.
"""
import datetime
import http.client
import os
import signal
import sys
import time
import traceback
import urllib.error

import crawl_api
import matching
import sources

# How long a run judges postings: what is not judged by then is left for the next run, and the run reports the rest.
RUN_DEADLINE_SECONDS = 50 * 60
# The dashboard, its token, and the record of the run it opened with the lease that goes with it.
RUN_VARIABLES = ("CRAWL_SERVER", "CRAWL_TOKEN", "CRAWL_RUN_ID", "CRAWL_RUN_LEASE")
# The exit code of a process that SIGTERM stopped, as a shell gives it: 128 and the number of the signal.
TERMINATED_EXIT_CODE = 128 + signal.SIGTERM


class RunFailed(Exception):
    """A run that stops before anything is reported; the message is the reason, for stderr and the run record."""


class Terminated(BaseException):
    """SIGTERM stopped the run. Like KeyboardInterrupt it is not an Exception, so no board boundary catches it."""


def stop_on_terminate(signal_number, frame):
    raise Terminated()


# What reading the bank's rates can fail with: a connection problem, or an answer in a shape that is not expected.
NETWORK_ERRORS = (
    urllib.error.URLError, TimeoutError, http.client.HTTPException, ValueError, KeyError, TypeError, AttributeError, IndexError, OSError,
)
# The most characters of an error that a reason keeps; the traceback in the log holds the rest.
REASON_LENGTH = 300


def error_reason(error):
    """An error as a short reason for the report: its name and the start of its message."""
    reason = f"{type(error).__name__}: {error}"
    return reason if len(reason) <= REASON_LENGTH else reason[: REASON_LENGTH - 1] + "…"


def enabled_sources(config):
    """The boards a run reads, in the order of SOURCES: every board not switched off in "disabled_boards"."""
    disabled = config.get("disabled_boards", [])
    unknown = [name for name in disabled if name not in sources.SOURCES]
    if unknown:
        raise RunFailed("the search rules switch off board(s) the script does not know: " + ", ".join(unknown))
    return {name: source for name, source in sources.SOURCES.items() if name not in disabled}


def load_exchange_rates(cached):
    """Today's central-bank rates (PLN per currency), and whether they are today's. Otherwise the last ones the dashboard kept."""
    try:
        table = sources.fetch_json(sources.EXCHANGE_RATES_URL)[0]
        return {rate["code"]: rate["mid"] for rate in table["rates"]}, True
    except NETWORK_ERRORS:
        return dict(cached), False


def representative_copy(copies, config):
    """Pick the copy of a role to show: remote first, then one with an office in a city accepted for a hybrid role."""

    def distance_from_preferred(role):
        has_accepted_city = matching.passes_work_mode("hybrid", role["cities"], config["location"])
        return (role["work_mode"] != "remote", not has_accepted_city, role["id"])

    return min(copies, key=distance_from_preferred)


def past_deadline(deadline):
    return time.monotonic() >= deadline


def assess_role(source, role, config, today, unreadable_pages):
    """Check a role against its job page: (role, None) to list it, (None, (stage, reason)) when it cannot be listed.

    A job page that cannot be fetched raises its connection error, and the caller leaves the role for the next run. A
    page in a shape the reader does not expect lists the role, and adds its error name to unreadable_pages."""
    try:
        details = source["enrich"](role, config)
    except sources.CONNECTION_ERRORS:
        raise
    except Exception as error:
        if not isinstance(error, sources.ROW_ERRORS):
            traceback.print_exc()
        role["notes"].append(f"job page not readable ({type(error).__name__})")
        unreadable_pages.append(type(error).__name__)
        return role, None
    cities = sources.text_values(details.get("cities"))
    role.update(work_mode=details.get("work_mode") or role["work_mode"], cities=cities or role["cities"])
    role["closes_on"] = details.get("closes_on") or role["closes_on"]
    role["salary_from"] = details.get("salary_from") if details.get("salary_from") is not None else role["salary_from"]
    role["posted_on"] = details.get("posted_on") or role.get("posted_on")
    failure = matching.listing_failure(role, config, today)
    if failure:
        return None, failure
    if role["salary_from"] is None and not config["pay"]["keep_without_pay"]:
        return None, ("pay", "no pay stated")
    spoken = config["languages"]["spoken"]
    failure = matching.listed_language_failure(details["languages"], spoken)
    if failure:
        return None, failure
    other_language = matching.language_required_in_text(details["ad_text"], spoken)
    if other_language:
        return None, ("language", f"job page asks for another language: “{other_language}”")
    musts = sources.text_values(details["musts"])
    failure = matching.requirement_failure(role["title"], musts, details["requirement_text"], config)
    if failure:
        return None, failure
    matched, missing = matching.assess_stack(musts, role["title"], config["role"], config["cv"]["skills"])
    is_polish = matching.is_polish_text(details["ad_text"]) if details.get("ad_in_polish") is None else details["ad_in_polish"]
    if "pl" in spoken:
        is_polish = False
    role["notes"] += details["notes"] + ["ad in Polish"] * is_polish
    role.update(contracts=sources.text_values(details["contracts"]), matched=matched, missing=missing, is_polish=is_polish)
    return role, None


class BoardRun:
    """What a run read and judged on one board, kept where it judges it.

    The memory a run starts with is read and never grown: the report and the counts of the run are made from the runs
    of the boards.
    """

    def __init__(self, name, memory, is_first_run):
        self.name = name
        self.memory = memory
        self.is_first_run = is_first_run
        self.listings = 0
        # The postings of the board that are new to the run, without the ones it judges again.
        self.fresh = 0
        self.notes = []
        self.matches = []
        # The roles the day lists as filtered out, each with the rule that dropped it and the reason.
        self.dropped = []
        # The roles the title rule dropped that the day does not list: a first run counts them.
        self.title_drops = 0
        self.listed = []
        self.dismissed = {}
        # The postings judged again. They were dropped before the search rules last changed, so they are not news.
        self.judged_again = set()

    def judge_listed(self, posting_ids):
        """Records the postings the run listed, and which of them it judged again."""
        for posting_id in posting_ids:
            self.listed.append(posting_id)
            if posting_id in self.memory["rejudged"]:
                self.judged_again.add(posting_id)

    def judge_dropped(self, posting_ids, reason):
        """Records the postings the run dropped, and which of them it judged again."""
        for posting_id in posting_ids:
            self.dismissed[posting_id] = reason
            if posting_id in self.memory["rejudged"]:
                self.judged_again.add(posting_id)

    def drop(self, role, failure, posting_ids, *, is_news):
        """Drops a role and records its postings. The day lists the role when the drop is news."""
        self.judge_dropped(posting_ids, failure[1])
        if is_news:
            self.dropped.append((role, failure))

    def drop_from_listing(self, role, failure, posting_ids, dropped_before):
        """Drops a role on what its listing says. A role dropped before the search rules last changed and dropped again
        from its listing is not news; a first run does not list what the title rule dropped, it counts it."""
        if failure[0] == "title" and not dropped_before:
            self.title_drops += 1
        self.drop(role, failure, posting_ids, is_news=matching.is_listed_drop(failure[0], dropped_before, self.is_first_run))

    def report(self):
        """What the report of the run says about the board."""
        return {"name": self.name, "listings": self.listings, "fresh": self.fresh, "notes": self.notes}


def assess_source(source_name, source, config, memory, is_first_run, today, deadline):
    """Read one board and judge every posting that is new to the run. Returns the run of the board.

    A posting the board gives twice is judged once: paging by offset or by page can repeat an offer while the board
    changes, and the report must hold each posting once."""
    listings, notes = source["listings"](config, is_first_run)
    board = BoardRun(source_name, memory, is_first_run)
    board.listings, board.notes = len(listings), notes
    groups, seen = {}, set()
    for listing in listings:
        if listing["id"] in memory["known"] or listing["id"] in seen:
            continue
        seen.add(listing["id"])
        groups.setdefault(listing["role_key"], []).append(listing)
    board.fresh = sum(1 for copies in groups.values() for copy in copies if copy["id"] not in memory["rejudged"])
    unreadable_pages, unfetched_pages, left_for_next_run = [], [], 0
    for copies in groups.values():
        # Every posting of the role was dropped before the search rules last changed, so this run judges it again.
        dropped_before = all(copy["id"] in memory["rejudged"] for copy in copies)
        failure = matching.role_failure(copies, config, today)
        if failure:
            board.drop_from_listing(representative_copy(copies, config), failure, [copy["id"] for copy in copies], dropped_before)
            continue
        passing = [copy for copy in copies if matching.listing_failure(copy, config, today) is None]
        role = representative_copy(passing, config)
        role["ids"] = [copy["id"] for copy in passing]
        board.judge_dropped([copy["id"] for copy in copies if copy["id"] not in role["ids"]], "another location")
        reported_on = matching.reported_before(role["identity"], memory["identities"])
        if reported_on:
            board.drop_from_listing(role, ("duplicate", f"already reported on {reported_on}"), role["ids"], dropped_before)
            continue
        failure = listing_precheck_failure(role, config)
        if failure:
            board.drop_from_listing(role, failure, role["ids"], dropped_before)
            continue
        if past_deadline(deadline):
            left_for_next_run += 1
            continue
        if source.get("opens_job_page", True):
            time.sleep(sources.REQUEST_PAUSE_SECONDS)
        try:
            assessment, failure = assess_role(source, role, config, today, unreadable_pages)
        except sources.CONNECTION_ERRORS as error:
            # Like a role past the deadline, the role is not judged, so it is not stored as judged unchecked.
            unfetched_pages.append(type(error).__name__)
            continue
        if assessment is None:
            # A drop made on the job page is news: the role then passed every rule of the listing.
            board.drop(role, failure, role["ids"], is_news=True)
            continue
        board.matches.append(assessment)
        board.judge_listed(role["ids"])
    if not board.listings:
        board.notes.append("returned no listings; the site may have changed")
    if unreadable_pages:
        errors = ", ".join(sorted(set(unreadable_pages)))
        board.notes.append(f"{len(unreadable_pages)} job pages could not be read: {errors}")
    if unfetched_pages:
        errors = ", ".join(sorted(set(unfetched_pages)))
        board.notes.append(f"{len(unfetched_pages)} job pages could not be fetched ({errors}); their roles are left for the next run")
    if left_for_next_run:
        board.notes.append(f"stopped at the run deadline; {left_for_next_run} roles left for the next run")
    return board


def listing_precheck_failure(role, config):
    """What the listing itself already says against a role, before its job page is opened."""
    failure = matching.listed_language_failure(role.get("languages") or [], config["languages"]["spoken"])
    if failure:
        return failure
    return matching.stack_failure(role["musts"], role["title"], config["role"], config["cv"]["skills"])


def match_ratio(role):
    counted = len(role["matched"]) + len(role["missing"])
    return len(role["matched"]) / counted if counted else 0


def read_boards(boards_to_read, config, memory, is_first_run, today, deadline):
    """Run every enabled board; a board that cannot be read is reported without stopping the others.
    Returns the run of each board that was read, and a line for each board that was not.

    Whatever a board fails with stops that board alone, and its traceback goes to the log. A stop from the keyboard is
    not an Exception, so it still ends the run."""
    boards, unread = [], []
    for source_name, source in boards_to_read.items():
        if past_deadline(deadline):
            unread.append(f"{source_name}: not started, the run deadline had passed")
            continue
        try:
            boards.append(assess_source(source_name, source, config, memory, is_first_run, today, deadline))
        except Exception as error:
            traceback.print_exc()
            unread.append(f"{source_name}: {error_reason(error)}")
    return boards, unread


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


def drop_to_json(role, failure):
    """A dropped role as the day's report stores it: what is shown, why it was dropped, and by which rule."""
    stage, reason = failure
    return {
        "source": role["source"],
        "title": role["title"],
        "company": role["company"],
        "contracts": role["contracts"],
        "reason": reason,
        "url": role["url"],
        "stage": stage,
    }


def memory_from(judged):
    """The memory a run reads: the postings it does not judge again, those it judges again, and the roles reported before.

    The dashboard sends only the last 90 days of it, and only the ids of the dismissed postings; their reasons are not read.
    A posting dismissed since the search rules last changed is not judged again; one dismissed before that is.
    """
    return {
        "known": set(judged["postings"]) | set(judged["dismissed"]),
        "rejudged": set(judged["rejudged"]),
        "identities": list(judged["identities"]),
    }


def run(start):
    """Search the enabled boards. Returns the headline, what the run found, and today's exchange rates when it got them.

    Raises RunFailed when a rule keeps the run from reporting anything.
    """
    rules = start["rules"]
    missing = [name for name in sources.SETTINGS_KEYS if name not in rules]
    if missing:
        raise RunFailed("the search rules lack the setting(s) " + ", ".join(missing))
    boards_to_read = enabled_sources(rules)
    if not boards_to_read:
        raise RunFailed("every board is switched off in disabled_boards")
    today = datetime.date.today()
    deadline = time.monotonic() + RUN_DEADLINE_SECONDS
    memory = memory_from(start["memory"])
    rates, has_todays_rates = load_exchange_rates(start["exchangeRates"])
    settings = dict(rules, exchange_rates=rates)

    boards, unread_boards = read_boards(boards_to_read, settings, memory, start["isFirstRun"], today, deadline)
    if len(unread_boards) == len(boards_to_read):
        raise RunFailed("; ".join(unread_boards))
    roles = sorted(
        (role for board in boards for role in board.matches),
        key=lambda role: (role["is_polish"], -match_ratio(role), -(role["salary_from"] or 0), role["source"]),
    )
    roles = merge_copies(roles, settings)
    rejected = sorted(
        ((role, failure) for board in boards for role, failure in board.dropped),
        key=lambda item: (item[0]["source"], item[0]["title"]),
    )
    other_titles = sum(board.title_drops for board in boards)
    # What the run judged. A posting dropped before the search rules last changed was judged again, so it is not new.
    listed = sorted(posting_id for board in boards for posting_id in board.listed)
    dismissed = {posting_id: reason for board in boards for posting_id, reason in board.dismissed.items()}
    judged_again = sum(len(board.judged_again) for board in boards)
    checked_posting_count = len(listed) + len(dismissed) - judged_again
    board_reports = [board.report() for board in boards]
    # How the headline ends: with the number judged again when the rules changed since they were dropped.
    headline_end = f". {judged_again} postings dropped before the search rules last changed were judged again." if judged_again else "."

    for line in unread_boards:
        print("Could not read: " + line)
    for line in board_warnings(board_reports):
        print("Warning: " + line)
    print(render_boards(board_reports))
    listed_by_title = sum(stage == "title" for _, (stage, _) in rejected)
    if judged_again:
        print(f"Judged again after a change of the search rules: {judged_again} postings that were dropped before.")
    if other_titles > listed_by_title:
        print(f"{other_titles - listed_by_title} roles with other titles were counted and not listed: a first run judges the whole window of every board.")
    if rejected:
        print(f"Filtered out today ({len(rejected)} roles, {listed_by_title} of them by title):")
        for role, (_, reason) in rejected:
            print(f"- [{role['source']}] {role['title']} — {role['company']} — {reason}")
    if not roles:
        headline = f"No new matches. {checked_posting_count} new postings checked" + headline_end
    else:
        stated, unstated = split_by_salary_disclosure(roles)
        headline = f"{len(stated)} new match{'es' if len(stated) != 1 else ''} and {len(unstated)} with no stated salary" + headline_end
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
        "boards": board_reports,
        "unread": [{"board": line.partition(": ")[0], "reason": line.partition(": ")[2]} for line in unread_boards],
        "matches": [match_to_json(role) for role in roles],
        "rejected": [drop_to_json(role, failure) for role, failure in rejected],
        "postings": {"listed": listed, "dismissed": dismissed},
        "reportedRoles": [matching.identity_to_json(role["identity"]) for role in roles],
    }
    return headline, report, rates if has_todays_rates else None


def report_end(outcome, detail):
    """Tells the dashboard how a run ended. When it cannot be told, the reason is printed and the exit code is the run's own."""
    try:
        crawl_api.finish(outcome, detail)
    except crawl_api.CrawlRejected as error:
        print(f"The dashboard did not take the end of the run: {error}", file=sys.stderr)


def run_recorded():
    """One run, recorded by the dashboard when it starts and when it ends. Returns the exit code. A stop from the
    keyboard or by SIGTERM, at any point of the run, ends it as interrupted."""
    try:
        return run_and_report()
    except KeyboardInterrupt:
        report_end("interrupted", "stopped from the keyboard")
        return 130
    except Terminated:
        report_end("interrupted", "stopped by SIGTERM")
        return TERMINATED_EXIT_CODE


def run_and_report():
    """Starts the run the dashboard opened, runs it and reports it. Returns the exit code."""
    try:
        start = crawl_api.start(os.getpid(), datetime.date.today().isoformat())
    except crawl_api.CrawlRejected as error:
        print(f"Shortlist failed, nothing was changed: {error}", file=sys.stderr)
        return 1
    try:
        headline, report, rates = run(start)
    except RunFailed as error:
        report_end("failed", str(error))
        print(f"Shortlist failed, nothing was changed: {error}", file=sys.stderr)
        return 1
    except Exception as error:
        report_end("failed", error_reason(error))
        raise
    try:
        crawl_api.finish("ok", headline, report, rates)
    except crawl_api.CrawlRejected as error:
        print(f"The shortlist ran, but the dashboard did not take its report: {error}", file=sys.stderr)
        # A report the dashboard answered and refused is closed as failed, so its record is not left open. A 409 says
        # the record is not this run's to close, and a dashboard that cannot be reached would not take that either.
        if error.status is not None and error.status != crawl_api.CONFLICT_STATUS:
            report_end("failed", f"the dashboard did not take the report: {error}")
        return 1
    return 0


def run_environment(environment):
    """The dashboard, its token, the run id and the lease the dashboard starts the script with, or None when one of
    them is missing or the run id is not a positive whole number."""
    server, token, run_id, lease = (environment.get(name) for name in RUN_VARIABLES)
    if not (server and token and lease and run_id and run_id.isdecimal() and int(run_id) > 0):
        return None
    return server, token, int(run_id), lease


def main():
    sys.stdout.reconfigure(line_buffering=True)
    environment = run_environment(os.environ)
    if environment is None:
        names = ", ".join(RUN_VARIABLES[:-1]) + " and " + RUN_VARIABLES[-1]
        print(f"Nothing was searched: the dashboard starts the shortlist and passes {names} to it.", file=sys.stderr)
        return 1
    crawl_api.configure(*environment)
    signal.signal(signal.SIGTERM, stop_on_terminate)
    return run_recorded()


if __name__ == "__main__":
    sys.exit(main())
