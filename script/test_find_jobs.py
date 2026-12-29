import contextlib
import datetime
import io
import os
import signal
import time
import unittest
import urllib.error
import xml.etree.ElementTree as ElementTree
from unittest import mock

import crawl_api
import find_jobs
import run_clock
from boards.common import build_role
from test_matching import make_config

TODAY = datetime.date(2026, 12, 21)


def make_listing(listing_id, **fields):
    values = dict(
        source="Test board", source_id="tb", listing_id=listing_id, title="Senior Frontend Developer (React)",
        company="Netguru", work_mode="remote", cities=[], seniorities=["Senior"], salary_from=20000, salary_text="B2B 20 000 PLN/mo",
        url=f"https://example.com/{listing_id}", detail_ref=listing_id, musts=["React"],
    )
    values.update(fields)
    return build_role(**values)


def job_page(**fields):
    details = {
        "musts": ["React", "TypeScript"], "requirement_text": "3 years of experience", "ad_text": "We build web apps in React.",
        "contracts": ["B2B 20 000–25 000 PLN/mo"], "languages": [], "notes": [],
    }
    details.update(fields)
    return details


def make_board(listings, enrich=None):
    def read_listings(config, is_first_run):
        if isinstance(listings, BaseException):
            raise listings
        return list(listings), []

    return {"listings": read_listings, "enrich": enrich or (lambda role, config: job_page()), "opens_job_page": False}


def empty_memory():
    return {"known": set(), "rejudged": set(), "identities": []}


def assess(board, deadline=None):
    config = dict(make_config(), exchange_rates={})
    return find_jobs.assess_source("Test board", board, config, empty_memory(), False, TODAY, deadline or time.monotonic() + 3600)


class BoardBoundary(unittest.TestCase):
    def test_a_board_that_fails_with_any_error_is_unread_and_the_others_are_kept(self):
        boards = {
            "Feed": make_board(ElementTree.ParseError("syntax error: line 1, column 0")),
            "Test board": make_board([make_listing("1")]),
        }
        log = io.StringIO()
        with contextlib.redirect_stderr(log):
            read, unread = find_jobs.read_boards(boards, dict(make_config(), exchange_rates={}), empty_memory(), False, TODAY, time.monotonic() + 3600)
        self.assertEqual(unread, ["Feed: ParseError: syntax error: line 1, column 0"])
        self.assertEqual([board.name for board in read], ["Test board"])
        self.assertEqual(len(read[0].matches), 1)
        self.assertIn("Traceback", log.getvalue())

    def test_a_stop_from_the_keyboard_still_ends_the_run(self):
        boards = {"Test board": make_board(KeyboardInterrupt())}
        with self.assertRaises(KeyboardInterrupt):
            find_jobs.read_boards(boards, dict(make_config(), exchange_rates={}), empty_memory(), False, TODAY, time.monotonic() + 3600)

    def test_sleep_during_a_board_ends_the_run(self):
        boards = {"Test board": make_board([make_listing("1")])}
        with mock.patch.object(run_clock, "slept_seconds", return_value=3600), self.assertRaises(run_clock.WentToSleep):
            find_jobs.read_boards(boards, dict(make_config(), exchange_rates={}), empty_memory(), False, TODAY, time.monotonic() + 3600)

    def test_a_long_reason_is_cut_short(self):
        reason = find_jobs.error_reason(ValueError("x" * 1000))
        self.assertEqual(len(reason), find_jobs.REASON_LENGTH)
        self.assertTrue(reason.startswith("ValueError: xxx"))


class JudgingABoard(unittest.TestCase):
    def test_a_posting_the_board_gives_twice_is_judged_once(self):
        board = assess(make_board([make_listing("1"), make_listing("1"), make_listing("2", cities=["Kraków"], work_mode="hybrid")]))
        self.assertEqual(len(board.matches), 1)
        self.assertEqual(board.matches[0]["ids"], ["tb:1", "tb:2"])
        self.assertEqual(board.listed, ["tb:1", "tb:2"])
        self.assertEqual(board.fresh, 2)

    def test_a_dropped_posting_given_twice_is_dismissed_once(self):
        junior = dict(title="Junior Frontend Developer", seniorities=["Junior"])
        board = assess(make_board([make_listing("1", **junior), make_listing("1", **junior)]))
        self.assertEqual(board.dismissed, {"tb:1": "level is junior"})
        self.assertEqual(len(board.dropped), 1)

    def test_the_role_shown_is_a_copy_that_passes(self):
        remote_under_the_floor = make_listing("1", salary_from=9000)
        krakow = make_listing("2", work_mode="hybrid", cities=["Kraków"])
        board = assess(make_board([remote_under_the_floor, krakow]))
        self.assertEqual(len(board.matches), 1)
        self.assertEqual(board.matches[0]["url"], "https://example.com/2")
        self.assertEqual(board.listed, ["tb:2"])
        self.assertEqual(board.dismissed, {"tb:1": "another location"})

    def test_a_job_page_that_cannot_be_fetched_leaves_the_role_for_the_next_run(self):
        def unreachable(role, config):
            raise urllib.error.HTTPError(role["url"], 429, "Too Many Requests", {}, None)

        board = assess(make_board([make_listing("1", salary_from=None)], enrich=unreachable))
        self.assertEqual((board.matches, board.listed, board.dismissed, board.dropped), ([], [], {}, []))
        self.assertEqual(board.notes, ["1 job pages could not be fetched (HTTPError); their roles are left for the next run"])

    def test_a_job_page_in_another_shape_lists_the_role_with_a_note(self):
        def unreadable(role, config):
            raise ElementTree.ParseError("not well-formed")

        log = io.StringIO()
        with contextlib.redirect_stderr(log):
            board = assess(make_board([make_listing("1")], enrich=unreadable))
        self.assertEqual(board.listed, ["tb:1"])
        self.assertEqual(board.matches[0]["notes"], ["job page not readable (ParseError)"])
        self.assertEqual(board.notes, ["1 job pages could not be read: ParseError"])
        self.assertIn("Traceback", log.getvalue())

    def test_a_role_past_the_deadline_is_left_for_the_next_run(self):
        board = assess(make_board([make_listing("1")]), deadline=time.monotonic() - 1)
        self.assertEqual((board.matches, board.listed, board.dismissed), ([], [], {}))
        self.assertEqual(board.notes, ["stopped at the run deadline; 1 roles left for the next run"])

    def test_a_job_page_gives_texts_only_to_the_report(self):
        board = assess(make_board([make_listing("1")], enrich=lambda role, config: job_page(musts=["React", None, ""], contracts=[None, "B2B"])))
        role = board.matches[0]
        self.assertEqual((role["matched"], role["missing"], role["contracts"]), (["React"], [], ["B2B"]))


class Report(unittest.TestCase):
    def test_every_link_of_a_listed_role_is_a_pair_of_texts(self):
        board = assess(make_board([make_listing("1")]))
        role = find_jobs.merge_copies(board.matches, make_config())[0]
        entry = find_jobs.match_to_json(role)
        self.assertEqual(entry["links"], [["Test board", "https://example.com/1"]])
        self.assertEqual(entry["seniorities"], ["Senior"])


class CareerPages(unittest.TestCase):
    POOL = {"candidates": [{"company": "Acme", "seenOn": "JustJoin.it"}], "recheck": []}
    PAGES = {"probed": ["Acme"], "found": [], "checked": [{"board": "lever", "token": "old", "openRoles": 0, "fittingRoles": 0, "isGone": True}]}

    def run_with(self, pool, refresh):
        rules = dict(make_config(), greenhouse={}, lever={}, ashby={})
        start = {"rules": rules, "memory": {"postings": [], "dismissed": {}, "rejudged": [], "identities": []}, "exchangeRates": {}, "isFirstRun": False}
        if pool:
            start["careerPool"] = pool
        board = assess(make_board([]))
        with mock.patch.object(find_jobs, "read_boards", return_value=([board], [])), \
                mock.patch.object(find_jobs, "load_exchange_rates", return_value=({}, False)), \
                mock.patch.object(find_jobs.career_pool, "refresh_pool", refresh), \
                contextlib.redirect_stdout(io.StringIO()) as printed, contextlib.redirect_stderr(io.StringIO()):
            _, report, _ = find_jobs.run(start)
        return report, printed.getvalue()

    def test_the_report_carries_what_the_pool_check_found(self):
        refresh = mock.Mock(return_value=self.PAGES)
        report, printed = self.run_with(self.POOL, refresh)
        self.assertEqual(report["careerPages"], self.PAGES)
        self.assertEqual(refresh.call_args.args[0], self.POOL)
        self.assertIn("1 companies tried, 0 pages found, 1 pages checked, 1 gone", printed)

    def test_without_a_pool_nothing_is_checked(self):
        refresh = mock.Mock()
        report, _ = self.run_with(None, refresh)
        self.assertNotIn("careerPages", report)
        refresh.assert_not_called()

    def test_a_pool_check_that_fails_leaves_the_run_ok_without_career_pages(self):
        report, printed = self.run_with(self.POOL, mock.Mock(side_effect=RuntimeError("boom")))
        self.assertNotIn("careerPages", report)
        self.assertIn("Career pages could not be refreshed: RuntimeError: boom", printed)


class RecordedRun(unittest.TestCase):
    def run_recorded(self, finish_errors, run=None):
        calls = []

        def finish(*arguments, slept=False):
            calls.append((*arguments, slept) if slept else arguments)
            if finish_errors:
                raise finish_errors.pop(0)

        found = mock.Mock(return_value=("1 new match", {"checked": 1}, None))
        with mock.patch.object(crawl_api, "start", return_value={"runId": 7}), mock.patch.object(crawl_api, "finish", finish), \
                mock.patch.object(find_jobs, "run", run or found), contextlib.redirect_stderr(io.StringIO()):
            code = find_jobs.run_recorded()
        return code, calls

    def test_a_report_that_is_taken_ends_well(self):
        code, calls = self.run_recorded([])
        self.assertEqual(code, 0)
        self.assertEqual(calls, [("ok", "1 new match", {"checked": 1}, None)])

    def test_a_report_the_dashboard_refuses_closes_the_run_as_failed(self):
        refused = crawl_api.CrawlRejected("the dashboard answered 400 to /api/crawl/result: bad report", 400)
        code, calls = self.run_recorded([refused])
        self.assertEqual(code, 1)
        self.assertEqual(calls[1], ("failed", "the dashboard did not take the report: the dashboard answered 400 to /api/crawl/result: bad report"))

    def test_a_rule_that_stops_the_run_ends_it_as_failed(self):
        code, calls = self.run_recorded([], run=mock.Mock(side_effect=find_jobs.RunFailed("every board is switched off in disabled_boards")))
        self.assertEqual(code, 1)
        self.assertEqual(calls, [("failed", "every board is switched off in disabled_boards")])

    def test_sigterm_ends_the_run_as_interrupted(self):
        def stopped_while_reading(start):
            os.kill(os.getpid(), signal.SIGTERM)
            time.sleep(5)

        previous = signal.signal(signal.SIGTERM, find_jobs.stop_on_terminate)
        try:
            code, calls = self.run_recorded([], run=stopped_while_reading)
        finally:
            signal.signal(signal.SIGTERM, previous)
        self.assertEqual(code, 143)
        self.assertEqual(calls, [("interrupted", "stopped by SIGTERM")])

    def test_a_stop_from_the_keyboard_ends_the_run_as_interrupted(self):
        code, calls = self.run_recorded([], run=mock.Mock(side_effect=KeyboardInterrupt()))
        self.assertEqual(code, 130)
        self.assertEqual(calls, [("interrupted", "stopped from the keyboard")])

    def test_sleep_during_the_run_ends_it_as_interrupted_and_says_how_long_the_mac_slept(self):
        with mock.patch.object(crawl_api, "start", return_value={"runId": 7}), mock.patch.object(crawl_api, "finish") as finish, \
                mock.patch.object(find_jobs, "run", side_effect=run_clock.WentToSleep(6 * 3600 + 58 * 60)), \
                contextlib.redirect_stderr(io.StringIO()):
            code = find_jobs.run_recorded()
        self.assertEqual(code, 1)
        finish.assert_called_once_with("interrupted", "the Mac slept for 6 h 58 min during the run", slept=True)

    def test_a_report_refused_as_a_conflict_or_unreachable_is_not_sent_again(self):
        for error in (crawl_api.CrawlRejected("closed", 409), crawl_api.CrawlRejected("unreachable", is_temporary=True)):
            code, calls = self.run_recorded([error])
            self.assertEqual(code, 1)
            self.assertEqual(len(calls), 1, error)


class Environment(unittest.TestCase):
    def test_the_four_variables_are_read(self):
        environment = {"CRAWL_SERVER": "http://localhost:4321", "CRAWL_TOKEN": "token", "CRAWL_RUN_ID": "12", "CRAWL_RUN_LEASE": "lease"}
        self.assertEqual(find_jobs.run_environment(environment), ("http://localhost:4321", "token", 12, "lease"))

    def test_without_one_of_them_or_with_a_run_id_that_is_not_a_positive_whole_number_nothing_runs(self):
        environment = {"CRAWL_SERVER": "http://localhost:4321", "CRAWL_TOKEN": "token", "CRAWL_RUN_ID": "12", "CRAWL_RUN_LEASE": "lease"}
        for name in find_jobs.RUN_VARIABLES:
            self.assertIsNone(find_jobs.run_environment({key: value for key, value in environment.items() if key != name}), name)
            self.assertIsNone(find_jobs.run_environment(dict(environment, **{name: ""})), name)
        for run_id in ("0", "-3", "1.5", "twelve", " 12"):
            self.assertIsNone(find_jobs.run_environment(dict(environment, CRAWL_RUN_ID=run_id)), run_id)

    def test_started_by_hand_the_script_says_why_it_cannot_run(self):
        log = io.StringIO()
        with mock.patch.dict(os.environ, {"CRAWL_SERVER": "", "CRAWL_RUN_ID": "x"}), contextlib.redirect_stderr(log):
            self.assertEqual(find_jobs.main(), 1)
        self.assertIn("passes CRAWL_SERVER, CRAWL_TOKEN, CRAWL_RUN_ID and CRAWL_RUN_LEASE to it", log.getvalue())


if __name__ == "__main__":
    unittest.main()
