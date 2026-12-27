import unittest

import vocab


class Words(unittest.TestCase):
    def test_a_city_is_one_word_without_case_or_accents(self):
        self.assertEqual(
            {vocab.spell_key("Kraków"), vocab.spell_key("Krakow"), vocab.spell_key("KRAKÓW")},
            {"krakow"},
        )

    def test_a_letter_with_a_stroke_is_folded_too(self):
        self.assertEqual(vocab.fold("młodszy"), "mlodszy")
        self.assertEqual(vocab.fold("włoski"), "wloski")
        self.assertEqual(vocab.fold_text("Łódź"), "Lodz")

    def test_a_letter_with_a_stroke_and_an_accent_keeps_its_letter(self):
        self.assertEqual(vocab.fold_text("Ǿrsted"), "Orsted")
        self.assertEqual(vocab.fold_text("ǽ"), "ae")

    def test_the_words_of_a_text(self):
        self.assertEqual(
            vocab.tokens("Senior Front-end Developer (Node.js, C++/C#)"),
            ["senior", "front", "end", "developer", "node", "js", "c++", "c#"],
        )
        self.assertEqual(vocab.tokens(""), [])

    def test_a_word_is_one_key_however_it_is_spelled(self):
        for word in ("frontend", "Front-end", "front end", "front_end", "FrontEnd", "FRONT END"):
            self.assertEqual(vocab.spell_key(word), "frontend", word)
        self.assertEqual(vocab.spell_key("full stack"), vocab.spell_key("FullStack"))
        self.assertEqual(vocab.spell_key("A/B Testing"), "abtesting")
        self.assertEqual(vocab.spell_key("C++"), "c++")
        self.assertEqual(vocab.spell_key(".NET"), "net")
        self.assertEqual(vocab.spell_key("  "), "")

    def test_the_short_names_of_a_technology(self):
        for word in ("React", "React.js", "ReactJS", "react js", "REACT_JS"):
            self.assertEqual(vocab.key(word), "react", word)
        for word in ("Node", "Node.js", "NodeJS", "node js"):
            self.assertEqual(vocab.key(word), "nodejs", word)
        for word in ("Next", "Next.js", "NextJS"):
            self.assertEqual(vocab.key(word), "nextjs", word)
        self.assertEqual(vocab.key("JS"), "javascript")
        self.assertEqual(vocab.key("TS"), "typescript")
        self.assertEqual(vocab.key("K8s"), "kubernetes")
        self.assertEqual(vocab.key("Postgres"), "postgresql")
        self.assertEqual(vocab.key("Dot Net"), vocab.key(".NET"))
        self.assertEqual(vocab.key("Amazon Web Services"), "aws")
        self.assertEqual(vocab.key("CSharp"), "c#")
        self.assertEqual(vocab.key("Express.js"), "express")
        for word in ("Material UI", "MUI", "Material-UI"):
            self.assertEqual(vocab.key(word), "mui", word)
        for word in ("Vue", "Vue.js", "VueJS"):
            self.assertEqual(vocab.key(word), "vue", word)
        # Angular and AngularJS are two frameworks, and stay two skills.
        self.assertNotEqual(vocab.key("Angular"), vocab.key("AngularJS"))

    def test_names_that_stay_apart(self):
        self.assertNotEqual(vocab.key("JavaScript"), vocab.key("Java"))
        self.assertNotEqual(vocab.key("C"), vocab.key("C++"))
        self.assertNotEqual(vocab.key("React"), vocab.key("React Native"))

    def test_a_skill_is_compared_without_accents(self):
        self.assertIn(vocab.spell_key("komunikatywność"), vocab.SOFT_SKILLS)
        self.assertEqual(vocab.spell_key("język angielski"), "jezykangielski")


class Titles(unittest.TestCase):
    def test_one_word_finds_every_spelling(self):
        titles = ("Senior Frontend Developer", "Senior Front-end Developer", "Senior Front End Engineer", "Senior front_end developer")
        for title in titles:
            for word in ("frontend", "front end", "front-end", "FrontEnd"):
                self.assertTrue(vocab.title_has(title, word), f"{word} in {title}")

    def test_a_word_is_matched_whole(self):
        self.assertFalse(vocab.title_has("Reactivations Engineer", "react"))
        self.assertFalse(vocab.title_has("International Sales", "intern"))
        self.assertFalse(vocab.title_has("Senior Designer", "design"))
        self.assertFalse(vocab.title_has("JavaScript Developer", "java"))
        self.assertFalse(vocab.title_has("C++ Developer", "c"))
        self.assertFalse(vocab.title_has("C Developer", "c++"))
        # The words of two other words do not make one.
        self.assertFalse(vocab.title_has("Confront Endpoint Security", "frontend"))
        self.assertFalse(vocab.title_has("Senior More Act Developer", "react"))

    def test_two_words_of_one_name_are_found_written_together_and_apart(self):
        for title, word in (
            ("DevOps Engineer", "dev ops"),
            ("Helpdesk Analyst", "help desk"),
            ("Help Desk Analyst", "helpdesk"),
            ("Machine-Learning Engineer", "machine learning"),
            ("Machine Learning Engineer", "machine-learning"),
            ("Dot Net Developer", ".net"),
            ("Fullstack Developer", "full stack"),
            ("Senior Full-stack Engineer", "fullstack"),
            ("CI/CD Engineer", "cicd"),
            ("CICD Engineer", "ci/cd"),
            ("A/B Testing Engineer", "ab testing"),
            ("Senior Backend Developer", "back end"),
        ):
            self.assertTrue(vocab.title_has(title, word), f"{word} in {title}")

    def test_a_technology_is_found_by_any_of_its_names(self):
        for title in ("Node.js Developer", "NodeJS Developer", "Node JS Developer", "Node.JS Developer"):
            for word in ("nodejs", "node.js", "node js", "node"):
                self.assertTrue(vocab.title_has(title, word), f"{word} in {title}")
        self.assertTrue(vocab.title_has("Next.js Developer", "javascript"))
        self.assertTrue(vocab.title_has("Kubernetes Engineer", "k8s"))
        self.assertTrue(vocab.title_has("React Native Developer", "react"))
        self.assertTrue(vocab.title_has("ReactJS Developer", "react"))

    def test_a_stored_name_of_three_words_or_more(self):
        self.assertTrue(vocab.title_has("Ruby on Rails Developer", "ruby on rails"))
        self.assertTrue(vocab.title_has("RubyOnRails Developer", "ruby on rails"))
        self.assertTrue(vocab.title_has("Data Engineer", "dataengineer"))
        self.assertTrue(vocab.title_has("Senior Software Engineer in Test", "software engineer in test"))
        self.assertFalse(vocab.title_has("Senior Software Engineer", "software engineer in test"))

    def test_a_polish_word_matches_in_either_spelling(self):
        self.assertTrue(vocab.title_has("Frontend Developer (stażysta)", "stazysta"))
        self.assertTrue(vocab.title_has("Programista Frontend", "programista frontend"))
        self.assertTrue(vocab.title_has("Programista Front-end", "programista frontend"))

    def test_the_first_word_of_a_list_that_a_title_contains(self):
        self.assertEqual(vocab.first_word_in("Senior React Native Developer", ["designer", "react native", "react"]), "react native")
        self.assertEqual(vocab.first_word_in("Senior React Native Developer", ["react", "react native"]), "react")
        self.assertIsNone(vocab.first_word_in("Backend Developer", ["frontend", "react"]))

    def test_an_empty_word_matches_nothing(self):
        self.assertFalse(vocab.title_has("Senior Frontend Developer", ""))
        self.assertFalse(vocab.title_has("Senior Frontend Developer", "."))

    def test_the_words_of_a_list_that_a_text_holds(self):
        words = ["React", "Next.js", "Redux Toolkit", "Tailwind CSS", "AWS", "Angular"]
        ad = "You know NextJS and Redux-Toolkit, TailwindCSS and Amazon Web Services (AWS)."
        self.assertEqual(vocab.names_in(ad, words), ["Redux Toolkit", "Tailwind CSS", "Next.js", "AWS"])
        self.assertEqual(vocab.names_in("No stack is named here.", words), [])
        self.assertEqual(vocab.names_in("React. React and again REACT", words), ["React"])


class Levels(unittest.TestCase):
    def test_the_level_of_a_title_in_english_and_polish(self):
        self.assertEqual(vocab.levels_of_title("Senior Frontend Developer"), {"senior"})
        self.assertEqual(vocab.levels_of_title("Mid Front-end Software Engineer (React)"), {"mid"})
        self.assertEqual(vocab.levels_of_title("Middle Frontend Developer"), {"mid"})
        self.assertEqual(vocab.levels_of_title("Frontend Tech Lead"), {"lead"})
        self.assertEqual(vocab.levels_of_title("Staff Software Engineer (Frontend)"), {"expert"})
        self.assertEqual(vocab.levels_of_title("Intern Frontend Developer"), {"trainee"})
        self.assertEqual(vocab.levels_of_title("Starszy Programista React"), {"senior"})
        self.assertEqual(vocab.levels_of_title("Junior/Senior Python Developer"), {"junior", "senior"})

    def test_a_title_that_names_no_level_and_one_whose_words_are_not_levels(self):
        self.assertEqual(vocab.levels_of_title("Front-end Software Engineer 2 (React)"), set())
        self.assertEqual(vocab.levels_of_title("International Sales"), set())

    def test_management_is_a_role_in_a_title_and_a_level_on_a_board(self):
        self.assertEqual(vocab.levels_of_title("Project Manager"), set())
        self.assertEqual(vocab.levels_of_title("Head of Engineering"), set())
        self.assertEqual(vocab.levels_of_tag("Manager"), {"manager"})
        self.assertEqual(vocab.levels_of_tag("Head / C-Level"), {"manager"})

    def test_the_level_word_of_each_board(self):
        self.assertEqual(vocab.levels_of_tag("mid"), {"mid"})
        self.assertEqual(vocab.levels_of_tag("Mid"), {"mid"})
        self.assertEqual(vocab.levels_of_tag("Regular"), {"mid"})
        self.assertEqual(vocab.levels_of_tag("medium"), {"mid"})
        self.assertEqual(vocab.levels_of_tag("Trainee"), {"trainee"})
        self.assertEqual(vocab.levels_of_tag("Lead / Manager"), {"lead", "manager"})
        self.assertEqual(vocab.levels_of_tag(""), set())
        self.assertEqual(vocab.levels_of_tag("Staź"), {"trainee"})

    def test_a_tag_of_pracuj_pl_names_one_level_however_many_words_it_has(self):
        levels = lambda name: vocab.levels_of_tag(name, vocab.PRACUJ_LEVELS)
        self.assertEqual(levels("Starszy specjalista / Starsza specjalistka (senior)"), {"senior"})
        self.assertEqual(levels("Specjalista (mid / Regular)"), {"mid"})
        self.assertEqual(levels("Młodszy specjalista / Młodsza specjalistka (junior)"), {"junior"})
        self.assertEqual(levels("Asystent"), {"junior"})
        self.assertEqual(levels("Ekspert"), {"expert"})
        self.assertEqual(levels("Praktykant / Stażysta"), {"trainee"})

    def test_the_words_a_board_is_asked_for(self):
        self.assertEqual(vocab.level_words_for(vocab.NOFLUFFJOBS_LEVELS, ["mid", "senior", "lead", "expert"]), ["mid", "senior", "lead", "expert"])
        self.assertEqual(vocab.level_words_for(vocab.NOFLUFFJOBS_LEVELS, ["lead", "manager"]), ["lead"])
        self.assertEqual(vocab.level_words_for(vocab.BULLDOGJOB_LEVELS, ["trainee", "mid", "expert"]), ["intern", "medium", "lead"])
        self.assertEqual(vocab.level_words_for(vocab.BULLDOGJOB_LEVELS, ["junior", "senior"]), ["junior", "senior"])

    def test_the_word_that_was_typed_for_mid_before_is_never_asked_of_a_board(self):
        # "Middle" and "mid" in the address of Bulldogjob return no role; its word is "medium".
        for accepted in (["mid"], ["trainee", "junior", "mid", "senior", "lead", "expert", "manager"]):
            asked = vocab.level_words_for(vocab.BULLDOGJOB_LEVELS, accepted) + vocab.level_words_for(vocab.NOFLUFFJOBS_LEVELS, accepted)
            self.assertNotIn("Middle", asked)
            self.assertNotIn("middle", asked)
        self.assertEqual(vocab.level_words_for(vocab.BULLDOGJOB_LEVELS, ["mid"]), ["medium"])
        self.assertEqual(vocab.levels_of_tag("medium"), {"mid"})


class ValuesOfABoard(unittest.TestCase):
    """A board whose search is not a text is asked for its own values, through the words of the Role section."""

    def test_what_the_words_of_a_frontend_role_ask_each_board_for(self):
        titles = ["frontend", "react", "javascript", "typescript", "ui developer", "web developer", "full stack"]
        skills = ["React", "Next.js", "TypeScript", "JavaScript"]
        self.assertEqual(vocab.board_values(vocab.JUSTJOIN_CATEGORY_OF, titles + skills), ["javascript"])
        self.assertEqual(vocab.board_values(vocab.NOFLUFFJOBS_CATEGORY_OF, titles + skills), ["frontend", "fullstack"])
        self.assertEqual(vocab.board_values(vocab.BULLDOGJOB_ROLE_OF, titles + skills), ["frontend", "fullstack"])
        self.assertEqual(vocab.board_values(vocab.BULLDOGJOB_SKILL_OF, titles + skills), ["React", "JavaScript", "TypeScript"])

    def test_a_word_is_read_through_its_key_and_a_value_comes_once(self):
        self.assertEqual(vocab.board_values(vocab.JUSTJOIN_CATEGORY_OF, ["Front-end", "JS", "React.js", "TypeScript"]), ["javascript"])
        self.assertEqual(vocab.board_values(vocab.NOFLUFFJOBS_CATEGORY_OF, ["Full-stack", "full stack"]), ["fullstack"])

    def test_a_word_a_board_has_no_value_for_is_not_asked_for(self):
        self.assertEqual(vocab.board_values(vocab.NOFLUFFJOBS_CATEGORY_OF, ["unity", "garden designer"]), [])
        self.assertEqual(vocab.board_values(vocab.BULLDOGJOB_SKILL_OF, ["react native", "next.js"]), [])

    def test_a_word_names_one_value_of_a_board(self):
        for words_of_value in (vocab.JUSTJOIN_CATEGORIES, vocab.NOFLUFFJOBS_CATEGORIES, vocab.BULLDOGJOB_ROLES, vocab.BULLDOGJOB_SKILLS):
            named = {}
            for value, words in words_of_value.items():
                for word in words:
                    self.assertIs(named.setdefault(vocab.key(word), value), value, word)

    def test_bulldogjob_is_asked_only_for_a_specialization_it_names(self):
        self.assertLessEqual(set(vocab.BULLDOGJOB_ROLES), set(vocab.BULLDOGJOB_SPECIALIZATIONS))


class Languages(unittest.TestCase):
    def test_the_code_a_board_writes_and_the_name_of_a_language(self):
        self.assertEqual(vocab.language_of_code("ua"), "uk")
        self.assertEqual(vocab.language_of_code("pl"), "pl")
        self.assertEqual(vocab.language_name("pl"), "Polish")
        self.assertEqual(vocab.language_name("de"), "German")
        self.assertEqual(vocab.language_name("xx"), "xx")

    def test_a_polish_adjective_is_found_with_or_without_accents(self):
        self.assertRegex("znajomość języka włoskiego", vocab.polish_pattern("wlosk"))
        self.assertRegex("jezyku wloskim", vocab.polish_pattern("wlosk"))
        self.assertNotRegex("języka polskiego", vocab.polish_pattern("wlosk"))

    def test_every_language_has_an_english_name_and_a_polish_stem(self):
        for code, (names, stem) in vocab.LANGUAGES.items():
            self.assertTrue(names, code)
            self.assertTrue(stem.isascii() and stem.isalpha(), code)
            self.assertIn(code, vocab.LANGUAGE_NAMES)


class Regions(unittest.TestCase):
    def test_the_words_of_the_accepted_regions(self):
        words = vocab.region_words(["poland", "europe"])
        self.assertIn("polska", words)
        self.assertIn("emea", words)
        self.assertNotIn("worldwide", words)
        self.assertEqual(vocab.region_words(["poland", "atlantis"]), vocab.region_words(["poland"]))


if __name__ == "__main__":
    unittest.main()
