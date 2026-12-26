"""Tests of the rules of matching.py. The titles and the companies are those of roles the dashboard stored.

Run with `python3 -m unittest discover -s script -p "test_*.py"`.
"""
import copy
import datetime
import unittest

import matching


def make_config(**sections):
    """The search rules in the shape a run reads them."""
    config = {
        "role": {
            "titles_any": ["frontend", "react", "full stack"],
            "titles_none": ["react native", "designer"],
            "skills_core": ["React", "Next.js", "TypeScript", "JavaScript"],
            "skills_other": ["Angular", "Vue", "Nuxt", "Svelte", "Python"],
        },
        "location": {"remote_regions": ["poland", "europe", "worldwide"], "remote_words": [], "hybrid_cities": ["Kraków"], "onsite_cities": []},
        "pay": {"min_monthly": 14000, "keep_without_pay": True},
        "level": {"accepted": ["mid", "senior", "lead", "expert"], "max_years_asked": 6},
        "languages": {"spoken": ["en", "uk", "ru"]},
        "cv": {"skills": ["HTML", "CSS", "JavaScript", "TypeScript", "React", "Next.js", "Node.js"]},
        "freshness": {"max_days": 10},
        "companies": {"excluded": []},
    }
    config.update(sections)
    return config


def make_role(**fields):
    role = {
        "source": "JustJoin.it", "id": "jj:1", "title": "Senior Frontend Developer (React)", "company": "Netguru",
        "work_mode": "remote", "cities": [], "seniorities": ["senior"], "levels": {"senior"}, "salary_from": 20000,
        "contracts": ["B2B 20 000–25 000 PLN/mo"], "url": "https://example.com/1", "musts": ["React"], "identity": {},
    }
    role.update(fields)
    return role


class Skills(unittest.TestCase):
    def test_a_technology_is_compared_without_case_accents_or_punctuation(self):
        self.assertEqual(matching.must_key("Next.js"), "nextjs")
        self.assertEqual(matching.must_key("TypeScript!"), "typescript")
        self.assertEqual(matching.must_key("C++"), "c++")
        self.assertEqual(matching.must_key("A/B Testing"), "abtesting")
        self.assertEqual(matching.must_key(None), "")

    def test_an_alias_makes_two_spellings_one_skill(self):
        for spelling in ("React", "ReactJS", "React.js", "react js"):
            self.assertEqual(matching.must_key(spelling), "react", spelling)
        self.assertEqual(matching.must_key("Node"), "nodejs")
        self.assertEqual(matching.must_key("Node.js"), "nodejs")
        self.assertEqual(matching.must_key("Next"), "nextjs")
        self.assertEqual(matching.must_key("REST API"), "rest")
        self.assertEqual(matching.must_key("restapi"), "rest")
        self.assertEqual(matching.must_key("Material-UI"), "mui")
        self.assertEqual(matching.must_key("Vue.js"), "vue")
        self.assertEqual(matching.must_key("Angular"), "angular")

    def test_what_stands_in_brackets_says_the_same_name(self):
        self.assertEqual(matching.must_key("Amazon Web Services (AWS)"), "aws")
        self.assertEqual(matching.must_key("Google Cloud Platform (GCP)"), "gcp")
        self.assertEqual(matching.must_key("React (with Redux)"), "react")

    def test_a_must_is_on_the_cv_when_the_cv_covers_it(self):
        cv = ["CSS", "HTML", "React", "Redux Toolkit", "AWS", "CI/CD"]
        cv_keys, longest = matching.key_set(cv), 2
        for must in ("CSS / HTML", "CSS3", "Amazon Web Services (AWS)", "ReactJS", "CI/CD", "Redux-Toolkit", "AWS"):
            self.assertTrue(matching.is_on_cv(must, cv_keys, longest), must)
        for must in ("React Native", "CI/CD pipelines", "Redux", "Angular", "Python", ""):
            self.assertFalse(matching.is_on_cv(must, cv_keys, longest), must)

    def test_the_musts_are_counted_against_the_cv_however_they_are_spelled(self):
        role = make_config()["role"]
        cv = ["React", "Redux Toolkit", "CSS", "HTML"]
        musts = ["ReactJS", "Redux-Toolkit", "CSS / HTML", "React Native", "Python"]
        matched, missing = matching.assess_stack(musts, "Senior Frontend Developer", role, cv)
        self.assertEqual(matched, ["ReactJS", "Redux-Toolkit", "CSS / HTML"])
        self.assertEqual(missing, ["React Native", "Python"])

    def test_a_soft_skill_or_a_language_is_not_counted_as_a_missing_skill(self):
        for must in ("Communication skills", "Komunikatywność", "Team player", "Praca w zespole", "English", "Język angielski", "German", "Angielski B2"):
            self.assertTrue(matching.is_soft_skill(must), must)
        for must in ("React", "TypeScript", "Node.js", "Git", "Jira", "Agile"):
            self.assertFalse(matching.is_soft_skill(must), must)


class TitleRules(unittest.TestCase):
    def setUp(self):
        self.role = make_config()["role"]

    def test_a_title_with_one_of_the_words_passes(self):
        self.assertIsNone(matching.title_failure("Front-end Software Engineer 2 (React)", self.role))
        self.assertIsNone(matching.title_failure("Senior Full Stack Developer", self.role))

    def test_a_title_without_them_is_dropped_by_the_title_rule(self):
        self.assertEqual(matching.title_failure("Python Developer", self.role), ("title", "no looked-for word in the title"))
        self.assertEqual(matching.title_failure("Mobile Team Leader", self.role)[0], "title")
        self.assertIsNone(matching.title_failure("Mobile Fullstack Team Leader", self.role))

    def test_an_excluded_word_wins_and_is_named(self):
        self.assertEqual(matching.title_failure("Senior React Native Developer", self.role), ("title", "title contains 'react native'"))
        self.assertEqual(matching.title_failure("Frontend Designer", self.role), ("title", "title contains 'designer'"))

    def test_the_musts_of_an_ad_are_the_skills_it_names(self):
        config = make_config()
        ad = "We need a React developer with Redux. Angular experience is not needed."
        self.assertEqual(matching.ad_musts(ad, config["role"], config["cv"]["skills"] + ["Redux"]), ["Angular", "React", "Redux"])
        self.assertEqual(matching.ad_musts(ad, config["role"], config["cv"]["skills"]), ["Angular", "React"])

    def test_a_skill_is_found_in_an_ad_however_the_ad_spells_it(self):
        role = make_config()["role"]
        words = ["React", "Redux", "Node.js", "C++", "REST API", "Tailwind CSS", "Material UI"]
        ad = "Experience with Redux. You know NodeJS, ReactJS and TailwindCSS, and a REST API. NextJS is a plus."
        # Next.js comes from the defining skills of the role: the ad names it too.
        self.assertEqual(
            matching.ad_musts(ad, role, words),
            ["Tailwind CSS", "REST API", "Next.js", "Node.js", "React", "Redux"],
        )
        # A word stays whole: JavaScript does not say Java, and C++ does not say C.
        self.assertEqual(
            matching.ad_musts("JavaScript, C++ and Redux Toolkit.", role, ["Java", "C", "Redux Toolkit"]),
            ["Redux Toolkit", "JavaScript"],
        )


class LevelRules(unittest.TestCase):
    def setUp(self):
        self.config = make_config()

    def test_a_role_tagged_mid_passes_when_mid_is_accepted(self):
        allegro = make_role(title="Front-end Software Engineer 2 (React)", company="Allegro", seniorities=["Mid"], levels={"mid"})
        self.assertIsNone(matching.level_failure(allegro, self.config["level"]["accepted"]))
        self.assertIsNone(matching.listing_failure(allegro, self.config))

    def test_a_role_tagged_mid_is_dropped_when_it_is_not(self):
        allegro = make_role(title="Front-end Software Engineer 2 (React)", seniorities=["Mid"], levels={"mid"})
        self.assertEqual(matching.level_failure(allegro, ["senior"]), ("level", "level is mid"))

    def test_the_level_is_what_the_tag_and_the_title_say(self):
        itfs = make_role(title="Senior Frontend Developer", seniorities=["Regular"], levels={"mid"})
        self.assertIsNone(matching.level_failure(itfs, ["senior"]))
        self.assertEqual(matching.level_failure(itfs, ["junior"]), ("level", "level is mid, senior"))

    def test_a_role_that_names_no_level_passes(self):
        role = make_role(title="Frontend Developer", seniorities=[], levels=set())
        self.assertIsNone(matching.level_failure(role, ["senior"]))

    def test_a_board_tag_of_management_counts_and_a_title_does_not(self):
        self.assertEqual(matching.role_levels(make_role(title="Project Manager", levels={"manager"})), {"manager"})
        self.assertEqual(matching.role_levels(make_role(title="Project Manager", levels=set())), set())


class PlaceRules(unittest.TestCase):
    def setUp(self):
        self.config = make_config()
        self.location = self.config["location"]

    def test_the_city_is_written_once_and_matched_without_accents(self):
        self.assertTrue(matching.passes_work_mode("hybrid", ["Kraków"], self.location))
        self.assertTrue(matching.passes_work_mode("hybrid", ["Krakow"], self.location))
        self.assertTrue(matching.passes_work_mode("hybrid", ["Warszawa", "KRAKÓW"], self.location))
        self.assertFalse(matching.passes_work_mode("hybrid", ["Warszawa"], self.location))

    def test_a_hybrid_role_in_another_city_says_which(self):
        role = make_role(work_mode="hybrid", cities=["Warszawa"])
        self.assertEqual(
            matching.work_mode_failure(role, self.location), ("location", "hybrid in Warszawa (no office in Kraków)")
        )
        self.assertEqual(
            matching.work_mode_failure(make_role(work_mode="hybrid", cities=[]), self.location),
            ("location", "hybrid, office city not stated"),
        )

    def test_an_on_site_role_passes_only_in_a_city_accepted_for_on_site(self):
        self.assertEqual(matching.work_mode_failure(make_role(work_mode="onsite", cities=["Kraków"]), self.location), ("location", "onsite in Kraków"))
        self.assertIsNone(matching.work_mode_failure(make_role(work_mode="onsite", cities=["Kraków"]), dict(self.location, onsite_cities=["Krakow"])))
        self.assertEqual(matching.work_mode_failure(make_role(work_mode="onsite", cities=[]), self.location), ("location", "onsite"))

    def test_a_remote_role_not_open_to_an_accepted_region_names_the_regions(self):
        restricted = make_role(work_mode="restricted", cities=[])
        self.assertEqual(
            matching.work_mode_failure(restricted, self.location), ("location", "remote, but not open to Poland, Europe, Worldwide")
        )
        self.assertEqual(
            matching.work_mode_failure(restricted, dict(self.location, remote_regions=[], remote_words=["cegeka-land"])),
            ("location", "remote, but not open to cegeka-land"),
        )
        # The regions are named from the nearest, whatever order they are stored in.
        shuffled = dict(self.location, remote_regions=["worldwide", "poland", "europe"])
        self.assertEqual(
            matching.work_mode_failure(restricted, shuffled), ("location", "remote, but not open to Poland, Europe, Worldwide")
        )
        self.assertIsNone(matching.work_mode_failure(make_role(work_mode="remote"), self.location))


class PayAndFreshness(unittest.TestCase):
    def setUp(self):
        self.config = make_config()
        self.today = datetime.date(2026, 12, 21)

    def test_the_floor_is_on_the_monthly_figure(self):
        self.assertEqual(matching.pay_failure(13000, self.config["pay"]), ("pay", "offers from 13 000 PLN/mo (floor 14 000)"))
        self.assertIsNone(matching.pay_failure(14000, self.config["pay"]))
        self.assertIsNone(matching.pay_failure(None, self.config["pay"]))

    def test_an_old_posting_is_dropped_by_its_age_and_zero_days_switches_the_rule_off(self):
        old = make_role(posted_on=datetime.date(2026, 12, 1))
        self.assertEqual(matching.listing_failure(old, self.config, self.today), ("age", "posted 1 Dec 2026 (more than 10 days ago)"))
        self.assertIsNone(matching.listing_failure(old, make_config(freshness={"max_days": 0}), self.today))
        closed = make_role(closes_on=datetime.date(2026, 12, 20))
        self.assertEqual(matching.listing_failure(closed, self.config, self.today), ("closed", "closed on 20 Dec 2026"))


class ListingRules(unittest.TestCase):
    def setUp(self):
        self.config = make_config()

    def test_a_listing_passes_every_rule(self):
        self.assertIsNone(matching.listing_failure(make_role(), self.config))

    def test_the_reason_is_that_of_the_rule_that_stopped_the_listing_last(self):
        role = make_role(title="Junior React Native Developer", levels={"junior"}, work_mode="onsite", cities=["Pune"], salary_from=100)
        self.assertEqual(matching.listing_failure(role, self.config)[0], "title")
        # The title names a level too: "Senior" in it makes the role pass, whatever the tag says.
        self.assertEqual(matching.listing_failure(dict(role, title="Senior Frontend Developer"), self.config)[0], "location")
        self.assertEqual(matching.listing_failure(dict(role, title="Junior Frontend Developer"), self.config)[0], "level")
        role.update(title="Senior Frontend Developer", work_mode="remote")
        self.assertEqual(matching.listing_failure(role, self.config)[0], "pay")

    def test_a_company_on_the_list_to_skip(self):
        config = make_config(companies={"excluded": ["Antal", "Sii"]})
        self.assertEqual(
            matching.listing_failure(make_role(company="Sii Sp. z o.o."), config), ("company", "Sii Sp. z o.o. is on the list of companies to skip")
        )
        self.assertIsNone(matching.listing_failure(make_role(company="Netguru"), config))

    def test_one_listing_that_passes_is_enough_and_the_furthest_failure_names_the_rest(self):
        warsaw = make_role(id="jj:2", work_mode="hybrid", cities=["Warszawa"])
        self.assertIsNone(matching.role_failure([make_role(), warsaw], self.config))
        junior = make_role(id="jj:3", title="Junior Frontend Developer", levels={"junior"})
        self.assertEqual(matching.role_failure([junior], self.config)[0], "level")
        # The listing in Warsaw got as far as the place rule, further than the junior one.
        self.assertEqual(matching.role_failure([junior, warsaw], self.config)[0], "location")


class ExperienceRules(unittest.TestCase):
    def test_at_most_the_accepted_years(self):
        self.assertEqual(matching.experience_failure("Minimum 7 years of professional experience", {"max_years_asked": 6}), ("experience", "asks for 7+ years of experience"))
        self.assertIsNone(matching.experience_failure("5+ years of experience, including 1 year of Next.js", {"max_years_asked": 6}))
        self.assertIsNone(matching.experience_failure("20 lat na rynku", {"max_years_asked": 6}))
        self.assertIsNone(matching.experience_failure("Minimum 10 years of experience", {"max_years_asked": 0}))

    def test_the_years_of_a_company_are_not_years_asked(self):
        self.assertIsNone(matching.minimum_years_asked("For 15 years we develop software for banks across Europe."))
        self.assertEqual(matching.minimum_years_asked("For 15 years we develop software. You have 3+ years of experience with React."), 3)

    def test_the_work_named_right_after_the_years_says_they_are_asked(self):
        self.assertEqual(matching.minimum_years_asked("5+ years developing web applications"), 5)
        self.assertEqual(matching.minimum_years_asked("At least 7 years of frontend development"), 7)
        self.assertEqual(matching.minimum_years_asked("4 years in web development"), 4)


class LanguageRules(unittest.TestCase):
    def setUp(self):
        self.config = make_config()
        self.spoken = self.config["languages"]["spoken"]

    def test_a_language_the_board_lists_and_the_owner_does_not_speak(self):
        self.assertEqual(matching.listed_language_failure([{"code": "pl", "level": "B2"}], self.spoken), ("language", "Polish listed as required"))
        self.assertEqual(matching.listed_language_failure([{"code": "de"}], self.spoken), ("language", "German listed as required"))
        self.assertIsNone(matching.listed_language_failure([{"code": "en"}, {"code": "ua"}], self.spoken))
        self.assertIsNone(matching.listed_language_failure([], self.spoken))

    def test_a_language_in_the_title(self):
        self.assertEqual(matching.language_in_title("Frontend Developer with German", self.spoken), "German")
        self.assertEqual(matching.language_in_title("Frontend Developer (niemiecki)", self.spoken), "German")
        self.assertIsNone(matching.language_in_title("Frontend Developer polski", self.spoken))
        self.assertIsNone(matching.language_in_title("Frontend Developer z angielskim", self.spoken))

    def test_an_english_page_that_asks_for_polish(self):
        self.assertTrue(matching.language_required_in_text("Very good communication skills in both Polish and English, and residence in Poland", self.spoken))

    def test_a_polish_page_that_asks_for_a_language(self):
        self.assertTrue(matching.language_required_in_text("Wymagana znajomość języka niemieckiego.", self.spoken))
        self.assertTrue(matching.language_required_in_text("Znajomość języka polskiego będzie atutem.", self.spoken))
        self.assertTrue(matching.language_required_in_text("Biegła znajomość języka włoskiego.", self.spoken))

    def test_a_language_that_is_spoken_is_never_a_reason(self):
        self.assertIsNone(matching.language_required_in_text("Wymagana znajomość języka niemieckiego.", ["en", "de"]))
        self.assertIsNone(matching.language_required_in_text("Very good command of Polish is required.", ["en", "pl"]))

    def test_what_only_looks_like_a_language(self):
        self.assertIsNone(matching.language_required_in_text("You will work with the German market team.", self.spoken))
        self.assertIsNone(matching.language_required_in_text("No Polish required. German market knowledge is a plus.", self.spoken))
        self.assertIsNone(matching.language_required_in_text("", self.spoken))

    def test_polish_as_a_word_of_the_work_is_not_the_language(self):
        ad = "You care about UI polish, accessibility and a high level of craft. Communication with designers is a plus."
        self.assertIsNone(matching.language_required_in_text(ad, self.spoken))
        self.assertIsNone(matching.language_required_in_text("Add polish to the product: animations are a plus.", self.spoken))

    def test_a_country_or_a_technology_is_not_the_language(self):
        ad = "Our client, a fintech from the Czech Republic, builds its mobile app in React Native and needs a senior engineer."
        self.assertIsNone(matching.language_required_in_text(ad, self.spoken))
        self.assertIsNone(matching.language_required_in_text("We are a Czech startup building in React Native.", self.spoken))

    def test_a_language_counts_only_with_a_word_that_asks_for_it_next_to_it(self):
        far = "German engineers built this product over many years, and clear communication matters to us."
        self.assertIsNone(matching.language_required_in_text(far, self.spoken))
        for ad in ("Fluent German is required.", "Languages: English (C1), German (B2).", "Native-level Czech speaker.",
                   "Czech language skills are a plus.", "You speak Dutch and English."):
            self.assertTrue(matching.language_required_in_text(ad, self.spoken), ad)

    def test_an_ad_in_a_language_not_spoken(self):
        polish = "O firmie i o projekcie. Jesteśmy zespołem, który tworzy oprogramowanie dla klientów z całego świata i z kraju, a w zespole pracujemy zdalnie i w biurze w Krakowie."
        english = "About us and the project. We are a team that builds software for clients around the world and at home, and in the team we work remotely and from the office in Krakow."
        self.assertTrue(matching.is_polish_text(polish))
        self.assertFalse(matching.is_polish_text(english))



class StackRules(unittest.TestCase):
    def setUp(self):
        self.config = copy.deepcopy(make_config())
        self.role = self.config["role"]
        self.cv = self.config["cv"]["skills"]

    def test_the_musts_are_counted_against_the_cv(self):
        self.assertEqual(matching.assess_stack(["React", "Redux", "TypeScript", "Angular"], "Frontend Developer", self.role, self.cv), (["React", "TypeScript"], ["Redux", "Angular"]))
        self.assertEqual(matching.assess_stack([], "Frontend Developer", self.role, self.cv), ([], []))

    def test_a_role_about_another_stack_is_dropped_and_says_which(self):
        failure = matching.stack_failure(["Angular", "RxJS"], "Frontend Developer", self.role, self.cv)
        self.assertEqual(failure[0], "skills")
        self.assertIn("Angular", failure[1])
        self.assertIn("not React, Next.js, TypeScript, JavaScript", failure[1])

    def test_a_role_with_neither_the_stack_nor_a_stack_word_in_the_title(self):
        self.assertEqual(
            matching.stack_failure(["Java", "Spring"], "Full Stack Developer", self.role, self.cv),
            ("skills", "none of React, Next.js, TypeScript, JavaScript in the role"),
        )
        self.assertIsNone(matching.stack_failure(["Java", "Spring"], "Senior Full Stack Developer (React)", self.role, self.cv))

    def test_a_role_with_no_defining_skills_is_judged_by_its_title_alone(self):
        no_skills = {"skills_core": [], "skills_other": []}
        self.assertEqual(matching.assess_stack(["Java", "Spring"], "Backend Developer", no_skills, self.cv), ([], ["Java", "Spring"]))
        self.assertIsNone(matching.stack_failure(["Java", "Spring"], "Backend Developer", no_skills, self.cv))

    def test_soft_skills_are_left_out_of_the_count(self):
        self.assertEqual(matching.assess_stack(["React", "English", "Komunikatywność"], "Frontend Developer", self.role, self.cv), (["React"], []))

    def test_the_kind_of_role_and_then_the_years(self):
        config = self.config
        self.assertEqual(matching.requirement_failure("Frontend Developer", ["Java"], "5 years of experience", config)[0], "skills")
        self.assertEqual(matching.requirement_failure("Frontend Developer", ["React"], "Minimum 8 years of experience", config)[0], "experience")
        self.assertIsNone(matching.requirement_failure("Frontend Developer", ["React"], "Minimum 3 years of experience", config))


class Identity(unittest.TestCase):
    def test_one_role_on_two_boards_is_one_identity(self):
        first = matching.role_identity("Netguru", "Senior Front-end Developer (React)")
        second = matching.role_identity("netguru Sp. z o.o.", "Senior Frontend Engineer / React")
        self.assertTrue(matching.same_role(first, second))
        self.assertEqual(matching.identity_to_json(first)["levels"], ["senior"])

    def test_the_level_is_the_ladder_word_whatever_the_spelling(self):
        middle = matching.role_identity("The Codest", "Middle Front-end Software Engineer (React)")
        mid = matching.role_identity("The Codest", "Mid Front-end Software Engineer (React)")
        self.assertTrue(matching.same_role(middle, mid))
        self.assertEqual(matching.identity_to_json(mid)["levels"], ["mid"])

    def test_another_company_or_level_is_another_role(self):
        role = matching.role_identity("Netguru", "Senior Frontend Developer (React)")
        self.assertFalse(matching.same_role(role, matching.role_identity("Netguru Polska", "Senior Frontend Developer (React)")))
        self.assertFalse(matching.same_role(role, matching.role_identity("Netguru", "Junior Frontend Developer (React)")))

    def test_a_reported_role_is_found_again(self):
        identity = matching.role_identity("Netguru", "Senior Front-end Developer (React)")
        stored = [dict(matching.identity_to_json(identity), date="2026-12-21")]
        self.assertEqual(matching.reported_before(matching.role_identity("Netguru", "Senior Frontend Engineer (React)"), stored), "2026-12-21")
        self.assertIsNone(matching.reported_before(matching.role_identity("Sii", "Senior Frontend Developer (React)"), stored))

    def test_a_short_word_that_says_what_the_role_is_tells_two_roles_apart(self):
        js = matching.role_identity("Netguru", "Senior JS Developer")
        qa = matching.role_identity("Netguru", "Senior QA Engineer")
        self.assertEqual(matching.identity_to_json(js)["tokens"], ["engineer", "js"])
        self.assertFalse(matching.same_role(js, qa))
        self.assertFalse(matching.same_role(matching.role_identity("Acme", "Embedded C Developer"), matching.role_identity("Acme", "Embedded C++ Developer")))
        self.assertEqual(matching.role_identity("Acme", "C# Developer"), matching.role_identity("Acme", "CSharp Developer"))
        self.assertEqual(matching.identity_to_json(matching.role_identity("Acme", "C# Developer"))["tokens"], ["c#", "engineer"])

    def test_another_short_word_is_left_out(self):
        self.assertEqual(matching.identity_to_json(matching.role_identity("Acme", "Frontend Developer (m/f/d)"))["tokens"], ["engineer", "frontend"])
        self.assertEqual(matching.identity_to_json(matching.role_identity("Acme", "Programista/ka React"))["tokens"], ["engineer", "react"])

    def test_a_company_without_its_legal_ending(self):
        self.assertEqual(matching.company_key("Sii Polska Sp. z o.o."), "sii polska")
        self.assertEqual(matching.company_key("PHOENIX CONTACT BUSINESS SERVICES SPÓŁKA Z OGRANICZONĄ ODPOWIEDZIALNOŚCIĄ"), "phoenix contact business services")
        self.assertEqual(matching.company_key("Comarch S.A."), "comarch")
        self.assertEqual(matching.company_key("Asseco Poland SA"), "asseco poland")
        self.assertEqual(matching.company_key("Dataart Solutions Sp. z o.o. Sp. k."), "dataart solutions")
        self.assertEqual(matching.company_key("Visa"), "visa")
        self.assertEqual(matching.company_key("SA"), "sa")
        self.assertEqual(matching.company_key(""), "")


class WhatADayLists(unittest.TestCase):
    def test_a_posting_judged_for_the_first_time_is_listed_whatever_dropped_it(self):
        self.assertTrue(matching.is_listed_drop("title", False, False))
        self.assertTrue(matching.is_listed_drop("level", False, False))
        self.assertTrue(matching.is_listed_drop("location", False, False))

    def test_a_first_run_counts_the_roles_dropped_by_the_title_rule_and_lists_the_others(self):
        self.assertFalse(matching.is_listed_drop("title", False, True))
        self.assertTrue(matching.is_listed_drop("level", False, True))

    def test_a_role_dropped_before_a_change_of_the_rules_is_not_listed_again(self):
        self.assertFalse(matching.is_listed_drop("title", True, False))
        self.assertFalse(matching.is_listed_drop("level", True, False))
        self.assertFalse(matching.is_listed_drop("level", True, True))


if __name__ == "__main__":
    unittest.main()
