import email.utils
import io
import json
import time
import unittest
import urllib.error
import urllib.parse
from unittest import mock

import sources
import run_clock
from boards import bulldogjob, career, common, greenhouse, justjoin, luxoft, nofluffjobs, onlyfrontendjobs, pracuj, solidjobs, theprotocol
from test_matching import make_config


def listing_fields(**fields):
    values = dict(
        source="Test board", source_id="tb", listing_id="1", title="Senior Frontend Developer", company="Netguru",
        work_mode="remote", cities=[], seniorities=["Senior"], salary_from=None, salary_text="", url="https://example.com/1",
        detail_ref="1", musts=[],
    )
    values.update(fields)
    return values


def next_data_page(props):
    return f'<script id="__NEXT_DATA__" type="application/json">{json.dumps({"props": {"pageProps": props}})}</script>'


def query_of(url):
    return {name: values[0] for name, values in urllib.parse.parse_qs(urllib.parse.urlparse(url).query).items()}


def bulldogjob_cards(count, start=0):
    return [
        {"id": f"b{number}", "position": "Senior Frontend Developer", "company": {"name": "Netguru"}, "experienceLevel": "senior"}
        for number in range(start, start + count)
    ]


def bulldogjob_page(jobs, total, filters):
    return next_data_page({"jobs": jobs, "totalCount": total, "slugState": {"page": 1, "perPage": 50, "filters": filters}})


def pracuj_offer(number):
    return {
        "groupId": f"p{number}", "jobTitle": "Frontend Developer", "companyName": "Zeta",
        "offers": [{"displayWorkplace": "Kraków, małopolskie", "offerAbsoluteUri": f"https://example.com/p{number}"}],
    }


def pracuj_page(numbers, total):
    return next_data_page({"groupedOffers": [pracuj_offer(number) for number in numbers], "groupedOffersTotalCount": total})


def pracuj_pages(count, size, total, start=0):
    numbers = range(start, start + count)
    return [pracuj_page(numbers[at:at + size], total) for at in range(0, count, size)]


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

    def test_a_request_cut_by_sleep_ends_the_run_instead_of_being_asked_again(self):
        pauses = []
        with mock.patch("urllib.request.urlopen", side_effect=urllib.error.URLError("reset")), mock.patch("time.sleep", pauses.append), \
                mock.patch.object(run_clock, "slept_seconds", return_value=3600), self.assertRaises(run_clock.WentToSleep):
            common.fetch_text("https://example.com")
        self.assertEqual(pauses, [])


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
        config = dict(self.config)
        config["location"] = dict(config["location"], hybrid_cities=["Wrocław", "Łódź"])
        url = nofluffjobs.nofluffjobs_search_url(common.board_settings(config, nofluffjobs.KEY, nofluffjobs.CONSTANTS), ["frontend", "fullstack"], config)
        self.assertIn("city%3Dremote%2Cwroclaw%2Clodz", url)
        self.assertIn("category%3Dfrontend%2Cfullstack", url)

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

    def test_a_luxoft_title_with_an_apostrophe_keeps_the_data_of_its_card(self):
        job = {
            "title": "Temenos TAP (Triple 'A' Plus) Developer with IBM WTX/ITX or TTI/TFI", "subtitle": "Temenos", "city": "Chennai",
            "location": "India", "url": "/jobs/temenos-tap-triple-a-plus-developer-26709",
        }
        data = json.dumps(job).replace("/", "\\/")
        page = f'<a href="{job["url"]}" class="jobs__list__job"><h2>{job["title"]}</h2><div class="job-bookmark" data-job=\'{data}\'></div></a>'
        self.assertEqual(luxoft.luxoft_cards(page), [job])

    def test_a_bulldogjob_page_without_work_modes_leaves_the_mode_of_the_listing(self):
        def page_with(work_modes):
            page = {"props": {"pageProps": {"__APOLLO_STATE__": {"Job:b1": {"locale": "en", "details": "React apps", "workModes": work_modes}}}}}
            return f'<script id="__NEXT_DATA__" type="application/json">{json.dumps(page)}</script>'

        for work_modes, work_mode in (([], None), (["hybrid"], "hybrid"), (["full-remote"], "remote"), (["office"], "onsite")):
            with mock.patch.object(bulldogjob, "fetch_text", return_value=page_with(work_modes)):
                self.assertEqual(bulldogjob.bulldogjob_enrich({"detail_ref": "b1"}, self.config)["work_mode"], work_mode, work_modes)


class JustJoinPages(unittest.TestCase):
    def read(self, pages, max_pages=50):
        config = dict(make_config(), exchange_rates={}, justjoin={"max_pages": max_pages})
        offer = {"guid": "j1", "title": "Frontend Developer", "companyName": "Gamma", "slug": "gamma-frontend"}
        answers = [{"data": [dict(offer, guid=f"j{number}")], "meta": {"next": {"cursor": cursor}}} for number, cursor in enumerate(pages)]
        with mock.patch.object(justjoin, "fetch_json", side_effect=answers) as fetch, mock.patch("time.sleep"):
            roles, notes = justjoin.justjoin_listings(config, False)
        return [role["id"] for role in roles], notes, fetch.call_count

    def test_the_pages_are_read_until_the_last(self):
        self.assertEqual(self.read([100, 200, None]), (["jj:j0", "jj:j1", "jj:j2"], [], 3))

    def test_a_run_after_the_first_asks_for_offers_of_any_age(self):
        config = dict(make_config(), exchange_rates={}, justjoin={})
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


class PracujPages(unittest.TestCase):
    def read(self, answers, words=("frontend", "react"), page_size=2, max_pages=3):
        role = dict(make_config()["role"], titles_any=list(words))
        config = dict(make_config(), exchange_rates={}, role=role, pracuj={"page_size": page_size, "max_pages": max_pages})
        with mock.patch.object(pracuj, "fetch_text", side_effect=answers) as fetch, mock.patch("time.sleep"):
            roles, notes = pracuj.pracuj_listings(config, False)
        return [role["id"] for role in roles], notes, [query_of(call.args[0]) for call in fetch.call_args_list]

    def test_every_page_is_read_until_the_count_the_board_names(self):
        ids, notes, queries = self.read(pracuj_pages(5, 2, 5) + pracuj_pages(5, 2, 5, start=10))
        self.assertEqual((len(ids), notes), (10, []))
        self.assertEqual([(query["kw"], query["pn"], query["rop"]) for query in queries], [
            ("frontend", "1", "2"), ("frontend", "2", "2"), ("frontend", "3", "2"),
            ("react", "1", "2"), ("react", "2", "2"), ("react", "3", "2"),
        ])

    def test_a_page_the_board_cuts_short_is_not_taken_for_the_last(self):
        ids, notes, queries = self.read(pracuj_pages(5, 2, 5) + pracuj_pages(5, 2, 5, start=10), page_size=4)
        self.assertEqual((len(ids), notes, len(queries)), (10, [], 6))

    def test_an_empty_page_ends_the_word(self):
        ids, notes, queries = self.read([pracuj_page([0, 1], 9), pracuj_page([], 9), pracuj_page([10, 11], 9), pracuj_page([], 9)])
        self.assertEqual((ids, notes, len(queries)), (["pj:p0", "pj:p1", "pj:p10", "pj:p11"], [], 4))

    def test_the_reading_stops_at_the_page_limit_and_one_note_names_every_word_that_has_more(self):
        ids, notes, queries = self.read(pracuj_pages(9, 2, 9) + pracuj_pages(9, 2, 9, start=10), max_pages=2)
        self.assertEqual((len(ids), len(queries)), (8, 4))
        self.assertEqual(notes, ["“frontend”, “react” have more than 2 pages; some ads were missed"])
        _, notes, _ = self.read(pracuj_pages(9, 2, 9), words=["frontend"], max_pages=2)
        self.assertEqual(notes, ["“frontend” has more than 2 pages; some ads were missed"])

    def test_a_page_that_does_not_say_how_many_ads_there_are_is_unread(self):
        with self.assertRaises(KeyError):
            self.read([next_data_page({"groupedOffers": [pracuj_offer(1)]})])

    def test_the_results_are_read_not_the_positioned_ads_that_follow_them(self):
        results = {"groupedOffers": [pracuj_offer(1)], "groupedOffersTotalCount": 1}
        positioned = {"groupedOffers": [pracuj_offer(2), pracuj_offer(3)], "groupedOffersTotalCount": 2}
        ids, notes, _ = self.read([next_data_page({"queries": [{"state": {"data": results}}, {"state": {"data": positioned}}]})], words=["frontend"])
        self.assertEqual((ids, notes), (["pj:p1"], []))


class WordsOfTheRole(unittest.TestCase):
    def read(self, board, answer):
        with mock.patch.object(board, "fetch_text", return_value=answer) as fetch, mock.patch("time.sleep"):
            board.SOURCE["listings"](dict(make_config(), exchange_rates={}), False)
        queries = [query_of(call.args[0]) for call in fetch.call_args_list]
        return [query.get("kw") or query.get("keyword") for query in queries]

    def test_pracuj_pl_theprotocol_and_luxoft_search_once_for_each_word_of_the_role(self):
        words = ["frontend", "react", "full stack"]
        pracuj_page = next_data_page({"groupedOffers": []})
        protocol_page = next_data_page({"offersResponse": {"offers": [], "page": {"number": 1, "count": 1}}})
        self.assertEqual(self.read(pracuj, pracuj_page), words)
        self.assertEqual(self.read(theprotocol, protocol_page), words)
        self.assertEqual(self.read(luxoft, "<html></html>"), words)

    def test_a_board_with_no_word_of_the_role_to_search_for_is_unread(self):
        config = dict(make_config(), exchange_rates={}, role={"titles_any": [" "], "titles_none": [], "skills_core": [], "skills_other": []})
        for board in (pracuj, theprotocol, luxoft):
            with self.assertRaisesRegex(ValueError, "the Role section names no word to search for", msg=board.NAME):
                board.SOURCE["listings"](config, False)


class Adapters(unittest.TestCase):
    def setUp(self):
        self.config = dict(make_config(), exchange_rates={})

    def read(self, board, answers, fetcher, config=None):
        with mock.patch.object(board, fetcher, side_effect=answers) as fetch, mock.patch("time.sleep"):
            roles, notes = board.SOURCE["listings"](config or self.config, False)
        return [role["id"] for role in roles], notes, [call.args[0] for call in fetch.call_args_list]

    def test_justjoin_is_asked_for_the_categories_of_the_words_of_the_role(self):
        ids, notes, urls = self.read(justjoin, [{"data": [], "meta": {}}], "fetch_json")
        self.assertEqual((ids, notes), ([], []))
        self.assertEqual(query_of(urls[0])["categories"], "javascript")

    def test_no_fluff_jobs_is_asked_for_the_categories_of_the_words_of_the_role(self):
        page = '<script id="serverApp-state" type="application/json">{"search": {"postings": []}}</script>'
        ids, notes, urls = self.read(nofluffjobs, [page], "fetch_text")
        self.assertEqual((ids, notes), ([], []))
        self.assertTrue(query_of(urls[0])["criteria"].startswith("category=frontend,fullstack "))

    def test_a_board_that_no_word_of_the_role_matches_is_unread_and_says_why(self):
        config = dict(self.config, role={"titles_any": ["garden designer"], "titles_none": [], "skills_core": ["Topiary"], "skills_other": []})
        for board in (justjoin, nofluffjobs):
            with self.assertRaisesRegex(ValueError, "no category of the board matches a word of the Role section", msg=board.NAME):
                board.SOURCE["listings"](config, False)

    def test_solidjobs_reads_the_whole_division_once(self):
        offers = lambda keys: [
            {"jobOfferKey": key, "title": "Senior Frontend Developer", "company": "Netguru", "url": f"https://solid.jobs/o/{key}", "isRemote": True}
            for key in keys
        ]
        pages = [{"jobs": offers(["a"]), "totalPages": 3}, {"jobs": offers(["b", "a"]), "totalPages": 3}, {"jobs": offers(["c"]), "totalPages": 3}]
        ids, notes, urls = self.read(solidjobs, pages, "fetch_json")
        self.assertEqual((ids, notes), (["sj:a", "sj:b", "sj:c"], []))
        self.assertEqual([query_of(url)["pageIndex"] for url in urls], ["0", "1", "2"])
        self.assertFalse(any("search" in url for url in urls))

    def test_solidjobs_stops_at_its_page_limit_and_says_so(self):
        with mock.patch.object(solidjobs, "fetch_json", return_value={"jobs": [], "totalPages": 9}) as fetch, mock.patch("time.sleep"):
            roles, notes = solidjobs.solidjobs_listings(dict(self.config, solidjobs={"max_pages": 2}), False)
        self.assertEqual((roles, notes, fetch.call_count), ([], ["stopped at 2 pages; some offers were missed"], 2))

    def test_bulldogjob_is_asked_for_its_specializations_and_technologies_at_the_levels_accepted(self):
        levels = ["medium", "senior", "lead"]
        answers = [
            bulldogjob_page(bulldogjob_cards(2), 2, {"role": [{"value": "frontend"}, {"value": "fullstack"}], "experienceLevel": levels}),
            bulldogjob_page(
                bulldogjob_cards(2, start=1), 60,
                {"skills": [{"value": "React"}, {"value": "TypeScript"}, {"value": "JavaScript"}], "experienceLevel": levels},
            ),
        ]
        ids, notes, urls = self.read(bulldogjob, answers, "fetch_text")
        self.assertEqual((ids, notes), (["bd:b0", "bd:b1", "bd:b2"], []))
        self.assertEqual([url.rsplit("/s/", 1)[1] for url in urls], [
            "role,frontend,fullstack/experienceLevel,medium,senior,lead/page,1",
            "skills,React,TypeScript,JavaScript/experienceLevel,medium,senior,lead/page,1",
        ])

    def test_bulldogjob_with_no_value_for_the_words_reads_every_role_at_the_levels_accepted(self):
        config = dict(self.config, role={"titles_any": ["garden designer"], "titles_none": [], "skills_core": [], "skills_other": []})
        ids, notes, urls = self.read(bulldogjob, [bulldogjob_page(bulldogjob_cards(1), 1, {"experienceLevel": ["medium", "senior", "lead"]})], "fetch_text", config)
        self.assertEqual((ids, notes), (["bd:b0"], []))
        self.assertEqual(urls, ["https://bulldogjob.pl/companies/jobs/s/experienceLevel,medium,senior,lead/page,1"])

    def test_a_bulldogjob_page_that_does_not_name_what_it_was_asked_for_is_unread(self):
        for filters in ({}, {"role": [{"value": "frontend"}], "experienceLevel": ["senior"]}):
            with mock.patch.object(bulldogjob, "fetch_text", return_value=bulldogjob_page([], 0, filters)), \
                self.assertRaisesRegex(ValueError, "the listing page does not name"):
                bulldogjob.bulldogjob_listings(self.config, False)

    def test_bulldogjob_stops_at_its_page_limit_and_says_so(self):
        config = dict(
            self.config, bulldogjob={"max_pages": 2}, role={"titles_any": ["frontend"], "titles_none": [], "skills_core": [], "skills_other": []},
        )
        filters = {"role": [{"value": "frontend"}], "experienceLevel": ["medium", "senior", "lead"]}
        answers = [bulldogjob_page(bulldogjob_cards(50, start=50 * page), 1000, filters) for page in range(3)]
        ids, notes, urls = self.read(bulldogjob, answers, "fetch_text", config)
        self.assertEqual((len(ids), notes, len(urls)), (100, ["stopped at 2 pages of frontend; some were missed"], 2))


class Registry(unittest.TestCase):
    def test_the_boards_keep_the_order_of_board_names_on_the_dashboard(self):
        self.assertEqual(
            list(sources.SOURCES),
            ["No Fluff Jobs", "JustJoin.it", "OnlyFrontendJobs", "SolidJobs", "Bulldogjob", "Pracuj.pl", "theprotocol.it",
             "Greenhouse", "Lever", "Ashby", "Luxoft"],
        )

    def test_every_board_has_a_reader_and_its_constants(self):
        for board in sources.BOARDS:
            self.assertTrue(callable(board.SOURCE["listings"]) and callable(board.SOURCE["enrich"]), board.NAME)
            self.assertIs(sources.BOARD_CONSTANTS[board.KEY], board.CONSTANTS)
        general_sections = {"role", "location", "pay", "level", "languages", "cv", "freshness", "companies"}
        self.assertLessEqual(set(sources.SETTINGS_KEYS) - general_sections, set(sources.BOARD_CONSTANTS))


if __name__ == "__main__":
    unittest.main()
