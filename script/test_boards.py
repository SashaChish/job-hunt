"""Tests of the readers of the boards in boards/, of what they share and of the list of them in sources.py, on answers
made up here; no board is called.

Run with `python3 -m unittest discover -s script -p "test_*.py"`.
"""
import email.utils
import io
import json
import time
import unittest
import urllib.error
from unittest import mock

import sources
from boards import bulldogjob, career, common, greenhouse, justjoin, nofluffjobs, onlyfrontendjobs, pracuj
from test_matching import make_config


def listing_fields(**fields):
    values = dict(
        source="Test board", source_id="tb", listing_id="1", title="Senior Frontend Developer", company="Netguru",
        work_mode="remote", cities=[], seniorities=["Senior"], salary_from=None, salary_text="", url="https://example.com/1",
        detail_ref="1", musts=[],
    )
    values.update(fields)
    return values


class RoleShape(unittest.TestCase):
    def test_a_list_of_a_role_keeps_only_its_texts(self):
        role = common.build_role(**listing_fields(seniorities=[None], cities=["Kraków", "", None], musts=["React", None, " "]))
        self.assertEqual((role["seniorities"], role["cities"], role["musts"]), ([], ["Kraków"], ["React"]))
        self.assertEqual(common.build_role(**listing_fields(salary_text=None))["contracts"], [])

    def test_a_listing_without_an_id_a_title_a_company_or_a_link_is_malformed(self):
        for field in ("listing_id", "title", "company", "url"):
            for value in (None, "", "  "):
                with self.assertRaises(ValueError, msg=f"{field}={value!r}"):
                    common.build_role(**listing_fields(**{field: value}))
        self.assertEqual(common.build_role(**listing_fields(listing_id=0))["id"], "tb:0")

    def test_a_malformed_listing_is_counted_and_the_others_are_kept(self):
        rows = [listing_fields(), listing_fields(listing_id="2", url=None), listing_fields(listing_id="3", company=None)]
        roles, notes = common.rows_to_roles(rows, lambda row: common.build_role(**row))
        self.assertEqual([role["id"] for role in roles], ["tb:1"])
        self.assertEqual(notes, ["2 malformed listing(s) could not be read"])


class Requests(unittest.TestCase):
    def too_many_requests(self, retry_after):
        headers = {} if retry_after is None else {"Retry-After": retry_after}
        return urllib.error.HTTPError("https://example.com", 429, "Too Many Requests", headers, io.BytesIO(b""))

    def test_a_429_waits_as_long_as_it_asks_within_a_bound(self):
        self.assertEqual(common.retry_pause(self.too_many_requests("7"), 0), 7)
        self.assertEqual(common.retry_pause(self.too_many_requests("3600"), 0), common.MAX_RETRY_AFTER_SECONDS)
        in_ten_seconds = email.utils.formatdate(time.time() + 10, usegmt=True)
        self.assertTrue(8 <= common.retry_pause(self.too_many_requests(in_ten_seconds), 0) <= 10)
        self.assertEqual(common.retry_pause(self.too_many_requests("soon"), 1), common.RETRY_PAUSE_SECONDS * 2)
        self.assertEqual(common.retry_pause(self.too_many_requests(None), 0), common.RETRY_PAUSE_SECONDS)

    def test_another_problem_waits_longer_with_each_retry(self):
        self.assertEqual(common.retry_pause(urllib.error.URLError("reset"), 2), common.RETRY_PAUSE_SECONDS * 3)

    def test_a_429_is_asked_again_after_the_pause_it_asks_for(self):
        answers = [self.too_many_requests("2")]
        pauses = []

        def urlopen(request, timeout):
            if answers:
                raise answers.pop()
            return mock.MagicMock(**{"__enter__.return_value.read.return_value": b"ok", "__enter__.return_value.headers": {}})

        with mock.patch("urllib.request.urlopen", urlopen), mock.patch("time.sleep", pauses.append), \
                mock.patch("sys.stderr", io.StringIO()):
            self.assertEqual(common.fetch_text("https://example.com"), "ok")
        self.assertEqual(pauses, [2])


class WorkModes(unittest.TestCase):
    def setUp(self):
        self.config = make_config()

    def test_a_remote_feed_role_counts_only_when_open_to_an_accepted_region(self):
        self.assertEqual(common.feed_work_mode("remote", "Remote - Europe", self.config), "remote")
        self.assertEqual(common.feed_work_mode("remote", "Poland", self.config), "remote")
        self.assertEqual(common.feed_work_mode("remote", "Remote - US", self.config), "restricted")
        self.assertEqual(common.feed_work_mode("remote", "", self.config), "restricted")
        words = make_config(location=dict(self.config["location"], remote_regions=[], remote_words=["DACH"]))
        self.assertEqual(common.feed_work_mode("remote", "Remote (DACH)", words), "remote")

    def test_another_feed_tag_keeps_its_name(self):
        self.assertEqual(common.feed_work_mode("hybrid", "Berlin, Germany", self.config), "hybrid")
        self.assertEqual(common.feed_work_mode("onsite", "", self.config), "onsite")

    def test_a_career_page_says_its_mode_in_a_field_or_in_its_location(self):
        self.assertEqual(career.career_mode("ON_SITE", "Remote"), "onsite")
        self.assertEqual(career.career_mode("OnSite", ""), "onsite")
        self.assertEqual(career.career_mode("remote", ""), "remote")
        self.assertEqual(career.career_mode("Hybrid", ""), "hybrid")
        self.assertEqual(career.career_mode(None, "Kraków (Hybrid)"), "hybrid")
        self.assertEqual(career.career_mode(None, "Remote, Poland"), "remote")
        self.assertEqual(career.career_mode(None, "Work from home"), "remote")
        self.assertEqual(career.career_mode("unknown", "Kraków, Poland"), "onsite")

    def test_a_career_page_role_gets_the_cities_accepted_for_its_mode(self):
        config = make_config(location=dict(make_config()["location"], onsite_cities=["Wrocław"]))
        self.assertEqual(career.career_cities("Wroclaw, Poland", "onsite", config), ["Wrocław"])
        self.assertEqual(career.career_cities("Krakow, Poland", "hybrid", config), ["Kraków"])
        self.assertEqual(career.career_cities("Krakow, Poland", "onsite", config), [])
        self.assertEqual(career.career_cities("Krakow, Poland", "remote", config), [])
        job = {"id": 11, "title": "Senior Frontend Engineer", "absolute_url": "https://example.com/11", "location": {"name": "Wrocław, Poland"}}
        role = greenhouse.greenhouse_role("acme", "Acme", job, dict(config, exchange_rates={}))
        self.assertEqual((role["work_mode"], role["cities"]), ("onsite", ["Wrocław"]))


class Readers(unittest.TestCase):
    def setUp(self):
        self.config = dict(make_config(), exchange_rates={})

    def test_no_fluff_jobs_names_a_city_without_its_accents(self):
        self.assertEqual(nofluffjobs.nofluffjobs_city_slug("Wrocław"), "wroclaw")
        self.assertEqual(nofluffjobs.nofluffjobs_city_slug("Łódź"), "lodz")
        self.assertEqual(nofluffjobs.nofluffjobs_city_slug("Zielona Góra"), "zielona-gora")
        config = dict(self.config, nofluffjobs={"categories": ["frontend"]})
        config["location"] = dict(config["location"], hybrid_cities=["Wrocław", "Łódź"])
        url = nofluffjobs.nofluffjobs_search_url(common.board_settings(config, nofluffjobs.KEY, nofluffjobs.CONSTANTS), config)
        self.assertIn("city%3Dremote%2Cwroclaw%2Clodz", url)

    def test_a_feed_title_without_a_company_is_malformed(self):
        self.assertEqual(onlyfrontendjobs.feed_title("Senior Frontend Engineer — Plentific (Remote - Europe)", "Remote - Europe"), ("Senior Frontend Engineer", "Plentific"))
        with self.assertRaises(ValueError):
            onlyfrontendjobs.feed_title("Senior Frontend Engineer at Plentific", "Remote - Europe")

    def test_a_pracuj_ad_names_its_contract_and_its_pay(self):
        offer = {"groupId": "p1", "jobTitle": "Frontend Developer", "companyName": "Zeta", "workModes": ["Praca hybrydowa"],
                 "offers": [{"displayWorkplace": "Kraków, małopolskie", "offerAbsoluteUri": "https://example.com/p1"}],
                 "salaryDisplayText": "22 600–28 800 zł brutto / mies.", "typesOfContract": ["Umowa o pracę", "Kontrakt B2B"]}
        role = pracuj.pracuj_role(offer, self.config)
        self.assertEqual((role["salary_from"], role["contracts"]), (22600, ["UoP/B2B 22 600–28 800 PLN/mo"]))

    def test_a_pracuj_ad_that_names_no_work_mode_is_on_site(self):
        offer = {"groupId": "p1", "jobTitle": "Frontend Developer", "companyName": "Zeta", "workModes": [],
                 "offers": [{"displayWorkplace": "Kraków, małopolskie", "offerAbsoluteUri": "https://example.com/p1"}]}
        role = pracuj.pracuj_role(offer, self.config)
        self.assertEqual((role["work_mode"], role["cities"]), ("onsite", ["Kraków"]))

    def test_a_bulldogjob_page_without_work_modes_leaves_the_mode_of_the_listing(self):
        def page_with(work_modes):
            page = {"props": {"pageProps": {"__APOLLO_STATE__": {"Job:b1": {"locale": "en", "details": "React apps", "workModes": work_modes}}}}}
            return f'<script id="__NEXT_DATA__" type="application/json">{json.dumps(page)}</script>'

        for work_modes, work_mode in (([], None), (["hybrid"], "hybrid"), (["full-remote"], "remote"), (["office"], "onsite")):
            with mock.patch.object(bulldogjob, "fetch_text", return_value=page_with(work_modes)):
                self.assertEqual(bulldogjob.bulldogjob_enrich({"detail_ref": "b1"}, self.config)["work_mode"], work_mode, work_modes)


class JustJoinPages(unittest.TestCase):
    def read(self, pages, max_pages=50):
        config = dict(make_config(), exchange_rates={}, justjoin={"categories": ["javascript"], "max_pages": max_pages})
        offer = {"guid": "j1", "title": "Frontend Developer", "companyName": "Gamma", "slug": "gamma-frontend"}
        answers = [{"data": [dict(offer, guid=f"j{number}")], "meta": {"next": {"cursor": cursor}}} for number, cursor in enumerate(pages)]
        with mock.patch.object(justjoin, "fetch_json", side_effect=answers) as fetch, mock.patch("time.sleep"):
            roles, notes = justjoin.justjoin_listings(config, False)
        return [role["id"] for role in roles], notes, fetch.call_count

    def test_the_pages_are_read_until_the_last(self):
        self.assertEqual(self.read([100, 200, None]), (["jj:j0", "jj:j1", "jj:j2"], [], 3))

    def test_a_run_after_the_first_asks_for_offers_of_any_age(self):
        config = dict(make_config(), exchange_rates={}, justjoin={"categories": ["javascript"]})
        with mock.patch.object(justjoin, "fetch_json", return_value={"data": [], "meta": {}}) as fetch:
            justjoin.justjoin_listings(config, False)
        self.assertNotIn("publishedAfter", fetch.call_args.args[0])

    def test_a_page_that_points_back_ends_the_reading(self):
        ids, notes, requests = self.read([100, 100, 100])
        self.assertEqual((ids, requests), (["jj:j0", "jj:j1"], 2))
        self.assertEqual(notes, ["the next page pointed back to one already read; the reading stopped there"])

    def test_the_reading_stops_at_the_page_limit(self):
        ids, notes, requests = self.read([100, 200, 300, 400], max_pages=2)
        self.assertEqual((ids, requests), (["jj:j0", "jj:j1"], 2))
        self.assertEqual(notes, ["stopped at 2 pages; some offers were missed"])


class Registry(unittest.TestCase):
    def test_the_boards_keep_the_order_of_board_names_on_the_dashboard(self):
        self.assertEqual(
            list(sources.SOURCES),
            ["No Fluff Jobs", "JustJoin.it", "OnlyFrontendJobs", "SolidJobs", "Bulldogjob", "Pracuj.pl", "theprotocol.it", "Luxoft",
             "Greenhouse", "Lever", "Ashby"],
        )

    def test_every_board_has_a_reader_and_its_constants(self):
        for board in sources.BOARDS:
            self.assertTrue(callable(board.SOURCE["listings"]) and callable(board.SOURCE["enrich"]), board.NAME)
            self.assertIs(sources.BOARD_CONSTANTS[board.KEY], board.CONSTANTS)
        general_sections = {"role", "location", "pay", "level", "languages", "cv", "freshness", "companies"}
        self.assertLessEqual(set(sources.SETTINGS_KEYS) - general_sections, set(sources.BOARD_CONSTANTS))


if __name__ == "__main__":
    unittest.main()
