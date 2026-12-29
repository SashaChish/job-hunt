import time
import unittest
import urllib.error
from unittest import mock

import career_pool
import run_clock
from boards import career
from test_matching import make_config

GITLAB_JOBS = {"jobs": [{"title": "Senior Frontend Engineer"}, {"title": "Designer"}, {"title": "Backend Engineer"}]}


def http_error(code):
    return urllib.error.HTTPError("https://example.com", code, "answer", {}, None)


def answering(answers):
    def fetch(url):
        answer = answers[url]
        if isinstance(answer, BaseException):
            raise answer
        return answer

    return mock.patch.object(career, "fetch_json", side_effect=fetch)


def make_pool_config(**sections):
    return make_config(
        greenhouse={"api_url": "https://gh.test/boards", "path": "/jobs"},
        lever={"api_url": "https://lever.test", "query": "?mode=json", "fallback_api_urls": ["https://lever.eu.test"]},
        ashby={"api_url": "https://ashby.test", "path": "", "query": ""},
        **sections,
    )


class Tokens(unittest.TestCase):
    def test_a_legal_suffix_is_dropped(self):
        self.assertEqual(career_pool.candidate_tokens("Docplanner sp. z o.o."), ["docplanner"])

    def test_several_words_are_tried_joined_and_hyphenated(self):
        self.assertEqual(career_pool.candidate_tokens("Box Company Ltd"), ["boxcompany", "box-company"])

    def test_one_word_gives_one_token(self):
        self.assertEqual(career_pool.candidate_tokens("Netguru"), ["netguru"])

    def test_an_empty_key_gives_no_token(self):
        self.assertEqual(career_pool.candidate_tokens(""), [])


class CheckingAPage(unittest.TestCase):
    def test_a_greenhouse_page_counts_its_roles_and_those_that_fit(self):
        with answering({"https://gh.test/boards/gitlab/jobs": GITLAB_JOBS}):
            self.assertEqual(career_pool.check_page("greenhouse", "gitlab", make_pool_config()), (3, 1))

    def test_a_lever_page_is_a_list_of_postings_with_a_text(self):
        postings = [{"text": "React Developer"}, {"text": "React Native Developer"}]
        with answering({"https://lever.test/acme?mode=json": postings}):
            self.assertEqual(career_pool.check_page("lever", "acme", make_pool_config()), (2, 1))

    def test_an_ashby_page_counts_its_jobs(self):
        with answering({"https://ashby.test/acme": {"jobs": [{"title": "Full Stack Developer"}]}}):
            self.assertEqual(career_pool.check_page("ashby", "acme", make_pool_config()), (1, 1))

    def test_an_empty_board_exists_with_no_roles(self):
        with answering({"https://gh.test/boards/acme/jobs": {"jobs": []}}):
            self.assertEqual(career_pool.check_page("greenhouse", "acme", make_pool_config()), (0, 0))

    def test_a_page_missing_on_every_host_is_none(self):
        answers = {"https://lever.test/acme?mode=json": http_error(404), "https://lever.eu.test/acme?mode=json": http_error(410)}
        with answering(answers):
            self.assertIsNone(career_pool.check_page("lever", "acme", make_pool_config()))

    def test_a_page_missing_on_the_first_host_is_read_on_the_fallback_host(self):
        answers = {"https://lever.test/acme?mode=json": http_error(404), "https://lever.eu.test/acme?mode=json": [{"text": "React Developer"}]}
        with answering(answers):
            self.assertEqual(career_pool.check_page("lever", "acme", make_pool_config()), (1, 1))

    def test_a_server_error_is_not_an_answer_about_the_page(self):
        with answering({"https://gh.test/boards/acme/jobs": http_error(500)}):
            with self.assertRaises(urllib.error.HTTPError):
                career_pool.check_page("greenhouse", "acme", make_pool_config())

    def test_the_titles_that_fit_follow_the_role_words(self):
        config = make_pool_config(role={"titles_any": ["designer"], "titles_none": []})
        with answering({"https://gh.test/boards/gitlab/jobs": GITLAB_JOBS}):
            self.assertEqual(career_pool.check_page("greenhouse", "gitlab", config), (3, 1))


class RefreshingThePool(unittest.TestCase):
    def refresh(self, pool, answers, deadline=None):
        with answering(answers) as fetch, mock.patch.object(career_pool, "POOL_PAUSE_SECONDS", 0):
            result = career_pool.refresh_pool(pool, make_pool_config(), deadline or time.monotonic() + 3600)
        return result, fetch

    def test_a_candidate_is_found_on_the_platform_that_has_its_page(self):
        answers = {
            "https://gh.test/boards/docplanner/jobs": http_error(404),
            "https://lever.test/docplanner?mode=json": [{"text": "React Developer"}, {"text": "Cook"}],
            "https://lever.eu.test/docplanner?mode=json": http_error(404),
            "https://ashby.test/docplanner": http_error(404),
        }
        pool = {"candidates": [{"company": "Docplanner sp. z o.o.", "seenOn": "JustJoin.it"}], "recheck": []}
        result, _ = self.refresh(pool, answers)
        self.assertEqual(
            result,
            {
                "probed": ["Docplanner sp. z o.o."],
                "found": [
                    {"board": "lever", "token": "docplanner", "company": "Docplanner sp. z o.o.", "seenOn": "JustJoin.it", "openRoles": 2, "fittingRoles": 1}
                ],
                "checked": [],
            },
        )

    def test_the_first_token_that_exists_wins(self):
        answers = {
            "https://gh.test/boards/boxcompany/jobs": {"jobs": [{"title": "React Developer"}]},
            "https://lever.test/boxcompany?mode=json": http_error(404),
            "https://lever.eu.test/boxcompany?mode=json": http_error(404),
            "https://lever.test/box-company?mode=json": http_error(404),
            "https://lever.eu.test/box-company?mode=json": http_error(404),
            "https://ashby.test/boxcompany": http_error(404),
            "https://ashby.test/box-company": http_error(404),
        }
        result, fetch = self.refresh({"candidates": [{"company": "Box Company", "seenOn": "x"}]}, answers)
        self.assertEqual([page["token"] for page in result["found"]], ["boxcompany"])
        self.assertNotIn(mock.call("https://gh.test/boards/box-company/jobs"), fetch.call_args_list)

    def test_a_connection_error_leaves_the_candidate_out_of_probed_and_keeps_what_was_found(self):
        answers = {
            "https://gh.test/boards/acme/jobs": {"jobs": [{"title": "React Developer"}]},
            "https://lever.test/acme?mode=json": urllib.error.URLError("down"),
            "https://ashby.test/acme": http_error(404),
        }
        result, _ = self.refresh({"candidates": [{"company": "Acme", "seenOn": "x"}]}, answers)
        self.assertEqual(result["probed"], [])
        self.assertEqual([page["board"] for page in result["found"]], ["greenhouse"])

    def test_a_candidate_with_no_page_anywhere_is_probed(self):
        answers = {
            "https://gh.test/boards/acme/jobs": http_error(404),
            "https://lever.test/acme?mode=json": http_error(404),
            "https://lever.eu.test/acme?mode=json": http_error(404),
            "https://ashby.test/acme": http_error(404),
        }
        result, _ = self.refresh({"candidates": [{"company": "Acme", "seenOn": "x"}]}, answers)
        self.assertEqual(result, {"probed": ["Acme"], "found": [], "checked": []})

    def test_a_page_checked_again_reports_its_counts(self):
        answers = {"https://gh.test/boards/gitlab/jobs": GITLAB_JOBS}
        result, _ = self.refresh({"candidates": [], "recheck": [{"board": "greenhouse", "token": "gitlab"}]}, answers)
        self.assertEqual(result["checked"], [{"board": "greenhouse", "token": "gitlab", "openRoles": 3, "fittingRoles": 1, "isGone": False}])

    def test_a_page_gone_on_every_host_is_reported_gone(self):
        answers = {"https://lever.test/old?mode=json": http_error(404), "https://lever.eu.test/old?mode=json": http_error(404)}
        result, _ = self.refresh({"recheck": [{"board": "lever", "token": "old"}]}, answers)
        self.assertEqual(result["checked"], [{"board": "lever", "token": "old", "openRoles": 0, "fittingRoles": 0, "isGone": True}])

    def test_a_page_that_cannot_be_read_is_left_out_of_checked(self):
        answers = {"https://ashby.test/acme": urllib.error.URLError("down")}
        result, _ = self.refresh({"recheck": [{"board": "ashby", "token": "acme"}]}, answers)
        self.assertEqual(result["checked"], [])

    def test_nothing_is_started_past_the_deadline(self):
        pool = {"candidates": [{"company": "Acme", "seenOn": "x"}], "recheck": [{"board": "ashby", "token": "acme"}]}
        result, fetch = self.refresh(pool, {}, deadline=time.monotonic() - 1)
        self.assertEqual(result, {"probed": [], "found": [], "checked": []})
        fetch.assert_not_called()

    def test_the_deadline_passing_inside_a_candidate_leaves_it_out_of_probed(self):
        answers = {"https://gh.test/boards/acme/jobs": http_error(404)}
        with answering(answers), mock.patch.object(career_pool, "POOL_PAUSE_SECONDS", 0), \
                mock.patch.object(run_clock, "STARTED_ON", (0, time.time())), mock.patch("time.monotonic", side_effect=[0, 0, 10, 10, 10]):
            result = career_pool.refresh_pool({"candidates": [{"company": "Acme", "seenOn": "x"}]}, make_pool_config(), 5)
        self.assertEqual(result["probed"], [])

    def test_the_mac_sleeping_inside_a_candidate_ends_the_run(self):
        answers = {"https://gh.test/boards/acme/jobs": http_error(404)}
        with answering(answers), mock.patch.object(career_pool, "POOL_PAUSE_SECONDS", 0), \
                mock.patch.object(run_clock, "slept_seconds", side_effect=[0, 3600]), self.assertRaises(run_clock.WentToSleep):
            career_pool.refresh_pool({"candidates": [{"company": "Acme", "seenOn": "x"}]}, make_pool_config(), time.monotonic() + 3600)


if __name__ == "__main__":
    unittest.main()
