"""Tests of vocab.py: run with `python3 -m unittest discover -s script -p "test_*.py"`."""
import unittest

import vocab


class FoldedWords(unittest.TestCase):
    def test_a_city_is_one_word_without_case_or_accents(self):
        self.assertEqual(
            {vocab.fold("Kraków"), vocab.fold("Krakow"), vocab.fold("KRAKÓW")},
            {"krakow"},
        )

    def test_a_letter_with_a_stroke_is_folded_too(self):
        self.assertEqual(vocab.fold("młodszy"), "mlodszy")
        self.assertEqual(vocab.fold("włoski"), "wloski")
        self.assertEqual(vocab.fold_text("Łódź"), "Lodz")

    def test_a_hyphen_underscore_or_space_inside_a_technology_counts_for_nothing(self):
        self.assertEqual(vocab.fold_title("Front-end Developer"), "frontend developer")
        self.assertEqual(vocab.fold_title("Front End Developer"), "frontend developer")
        self.assertEqual(vocab.fold_title("front_end developer"), "frontend developer")
        self.assertEqual(vocab.fold_title("Full-stack / Full Stack / Fullstack"), "fullstack / fullstack / fullstack")
        self.assertEqual(vocab.fold_title("React-Native Developer"), "reactnative developer")

    def test_the_dots_and_pluses_of_a_name_stay(self):
        self.assertEqual(vocab.fold_title("Node.js Developer"), "node.js developer")
        self.assertEqual(vocab.fold_title("Node JS Developer"), "nodejs developer")
        self.assertEqual(vocab.fold_title("C++ / C# / .NET"), "c++ / c# / .net")

    def test_a_skill_is_compared_without_accents(self):
        self.assertIn(vocab.as_skill("komunikatywność"), vocab.SOFT_SKILLS)
        self.assertIn(vocab.as_skill("język angielski"), {"jezykangielski"})


class Titles(unittest.TestCase):
    def test_one_word_finds_every_spelling(self):
        for title in ("Senior Frontend Developer", "Senior Front-end Developer", "Senior Front End Engineer"):
            self.assertTrue(vocab.title_has(title, "frontend"), title)
            self.assertTrue(vocab.title_has(title, "front end"), title)

    def test_a_word_is_matched_whole(self):
        self.assertFalse(vocab.title_has("Reactivations Engineer", "react"))
        self.assertFalse(vocab.title_has("International Sales", "intern"))
        self.assertFalse(vocab.title_has("Senior Designer", "design"))

    def test_a_phrase_is_found_glued(self):
        self.assertTrue(vocab.title_has("React Native Developer", "react native"))
        self.assertTrue(vocab.title_has("Senior Full-stack Engineer", "full stack"))
        self.assertTrue(vocab.title_has("Fullstack Developer", "full stack"))

    def test_a_dotted_name_is_found_in_a_dotted_name_and_nowhere_inside_another_word(self):
        self.assertTrue(vocab.title_has(".NET Developer", ".net"))
        self.assertTrue(vocab.title_has("ASP.NET Developer", ".net"))
        self.assertFalse(vocab.title_has("Network Engineer", ".net"))
        self.assertFalse(vocab.title_has("Internet Specialist", ".net"))

    def test_a_polish_word_matches_in_either_spelling(self):
        self.assertTrue(vocab.title_has("Frontend Developer (stażysta)", "stazysta"))
        self.assertTrue(vocab.title_has("Programista Frontend", "programista frontend"))

    def test_the_first_word_of_a_list_that_a_title_contains(self):
        self.assertEqual(vocab.first_word_in("Senior React Native Developer", ["designer", "react native", "react"]), "react native")
        self.assertIsNone(vocab.first_word_in("Backend Developer", ["frontend", "react"]))

    def test_an_empty_word_matches_nothing(self):
        self.assertFalse(vocab.title_has("Senior Frontend Developer", ""))
        self.assertFalse(vocab.title_has("Senior Frontend Developer", "."))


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
