"""The words the rules share: levels, languages, skills and places. The owner ticks a level and a language, and this
module knows how each board, each title and each ad spells them. Standard library only, like the rest of the script."""
import re
import unicodedata

# Letters that NFKD cannot take apart, each with the plain letters it stands for.
SOLID_LETTERS = {
    "ł": "l", "Ł": "L", "ø": "o", "Ø": "O", "đ": "d", "Đ": "D", "ß": "ss", "æ": "ae", "Æ": "AE", "œ": "oe", "Œ": "OE",
    "ı": "i", "ŧ": "t", "Ŧ": "T",
}

LEVELS = ("trainee", "junior", "mid", "senior", "lead", "expert", "manager")

# Words of a title, English and Polish, that name each level. A title may name more than one ("Junior/Senior").
LEVEL_WORDS = {
    "trainee": ("trainee", "intern", "stazysta", "praktykant", "staz", "fresher"),
    "junior": ("junior", "mlodszy", "mlodsza", "assistant", "asystent", "graduate"),
    "mid": ("mid", "middle", "medium", "regular", "medior", "intermediate"),
    "senior": ("senior", "starszy", "starsza"),
    "lead": ("lead",),
    "expert": ("expert", "ekspert", "staff", "principal"),
}
# Management is a role in a title ("Project Manager", "Kierownik Projektu"), not a level: it counts when a board
# gives it as the level of a role.
MANAGEMENT_WORDS = ("manager", "menedzer", "head", "director", "dyrektor", "executive")
LEVEL_WORDS_IN_TITLE = {word: level for level, words in LEVEL_WORDS.items() for word in words}

# How Pracuj.pl writes a level, where one tag names more than one: the first word found decides.
PRACUJ_LEVELS = (
    ("starszy", "senior"), ("starsza", "senior"), ("senior", "senior"), ("ekspert", "expert"),
    ("mlodszy", "junior"), ("mlodsza", "junior"), ("junior", "junior"), ("asystent", "junior"),
    ("praktykant", "trainee"), ("stazysta", "trainee"),
    ("kierownik", "lead"), ("menedzer", "manager"), ("dyrektor", "manager"),
    ("mid", "mid"), ("regular", "mid"), ("specjalista", "mid"),
)
# The word each board takes in its own search for a level, as read from what each board answers. A level the board
# cannot ask for is left out. No board knows "middle". Bulldogjob writes mid as "medium" in its address: "mid" and
# "middle" there return no role at all.
NOFLUFFJOBS_LEVELS = {"trainee": "trainee", "junior": "junior", "mid": "mid", "senior": "senior", "lead": "lead", "expert": "expert"}
BULLDOGJOB_LEVELS = {"trainee": "intern", "junior": "junior", "mid": "medium", "senior": "senior", "lead": "lead", "expert": "lead"}

# A code, the names the language has in an English ad, and the stem of its adjective in a Polish ad.
LANGUAGES = {
    "en": (("english",), "angielsk"),
    "pl": (("polish",), "polsk"),
    "de": (("german",), "niemieck"),
    "uk": (("ukrainian",), "ukrainsk"),
    "ru": (("russian",), "rosyjsk"),
    "be": (("belarusian",), "bialorusk"),
    "fr": (("french",), "francusk"),
    "es": (("spanish",), "hiszpansk"),
    "it": (("italian",), "wlosk"),
    "pt": (("portuguese",), "portugalsk"),
    "nl": (("dutch",), "niderlandzk"),
    "cs": (("czech",), "czesk"),
    "sk": (("slovak",), "slowack"),
    "hu": (("hungarian",), "wegiersk"),
    "ro": (("romanian",), "rumunsk"),
    "tr": (("turkish",), "tureck"),
    "sv": (("swedish",), "szwedzk"),
    "no": (("norwegian",), "norwes"),
    "da": (("danish",), "dunsk"),
    "fi": (("finnish",), "finsk"),
    "lt": (("lithuanian",), "litewsk"),
    "lv": (("latvian",), "lotewsk"),
    "et": (("estonian",), "estonsk"),
    "el": (("greek",), "greck"),
    "bg": (("bulgarian",), "bulgarsk"),
    "hr": (("croatian",), "chorwack"),
    "sr": (("serbian",), "serbsk"),
    "sl": (("slovenian",), "slowensk"),
    "zh": (("chinese", "mandarin", "cantonese"), "chinsk"),
    "ja": (("japanese",), "japonsk"),
    "ko": (("korean",), "koreansk"),
    "ar": (("arabic",), "arabsk"),
    "hi": (("hindi",), "hindi"),
}
# A code as a board writes it, when it differs from ours.
LANGUAGE_CODE_ALIASES = {"ua": "uk"}
LANGUAGE_NAMES = {code: names[0].capitalize() for code, (names, _) in LANGUAGES.items()}

# Where a remote role may be done from: the name of a region and the words a location uses to say it.
REGIONS = {
    "poland": ("Poland", ("poland", "polska")),
    "europe": ("Europe", ("europe", "european", "emea", "eu", "eea")),
    "worldwide": ("Worldwide", ("worldwide", "global", "anywhere", "international", "world")),
}

# What a technology is also called, as normalize_skill reads it: without case, accents or punctuation, spaces kept.
SKILL_ALIASES = {
    "js": "javascript", "ts": "typescript", "reactjs": "react", "react js": "react",
    "next": "nextjs", "next js": "nextjs", "node": "nodejs", "node js": "nodejs",
    "vuejs": "vue", "vue js": "vue", "angular js": "angularjs",
    "html5": "html", "css3": "css", "tailwind": "tailwind css", "material ui": "mui", "materialui": "mui",
    "rest api": "rest", "rest apis": "rest", "restful": "rest", "restapi": "rest",
    "postgres": "postgresql", "psql": "postgresql", "k8s": "kubernetes", "dotnet": "net",
    "amazon web services": "aws", "google cloud platform": "gcp",
}

# Words of a title that say where a role is and not what it is.
PLACE_WORDS = (
    {"remote", "hybrid", "onsite", "office", "poland", "polska", "krakow", "warsaw", "warszawa", "wroclaw"}
    | {word for _, words in REGIONS.values() for word in words}
)

TITLE_SYNONYMS = {"developer": "engineer", "programmer": "engineer", "programista": "engineer", "inzynier": "engineer"}

GLUED = re.compile(r"(?<=[a-z0-9])[-_](?=[a-z0-9])")
WHOLE_WORD = r"(?<![a-z0-9]){}(?![a-z0-9])"
# Names of technologies that are written with and without a space or a hyphen: they count for one word.
COMPOUNDS = (
    "front end", "full stack", "back end", "react native", "react js", "node js", "next js", "vue js", "angular js",
    "dot net",
)
COMPOUND_PATTERN = re.compile(r"(?<![a-z0-9])(?:" + "|".join(COMPOUNDS) + r")(?![a-z0-9])")
POLISH_ACCENTS = {"a": "aą", "c": "cć", "e": "eę", "l": "lł", "n": "nń", "o": "oó", "s": "sś", "z": "zźż"}


def fold_text(text):
    """Text without accents, so "Kraków" and "Krakow" are one word. The case stays."""
    plain = "".join(SOLID_LETTERS.get(character, character) for character in text or "")
    return "".join(character for character in unicodedata.normalize("NFKD", plain) if character.isascii())


def fold(text):
    """Text without case or accents."""
    return fold_text(text).lower()


def as_skill(word):
    """A word as the skill rules compare it: folded, without spaces or punctuation."""
    return re.sub(r"[^a-z0-9]", "", fold(word))


# Skills that say nothing about a stack, English and Polish. A must that names a language is read by the language
# rule instead, so it is not listed here.
SOFT_SKILLS = {
    as_skill(word) for word in (
        "communication", "communication skills", "komunikatywność", "komunikacja", "teamwork", "team player",
        "praca w zespole", "praca zespołowa", "collaboration", "interpersonal skills", "problem solving",
        "rozwiązywanie problemów", "analytical thinking", "analityczne myślenie", "time management",
        "zarządzanie czasem", "attention to detail", "dokładność", "proactivity", "proactive", "samodzielność",
        "independence", "responsibility", "odpowiedzialność", "eager to learn", "chęć uczenia się", "kreatywność",
        "creativity",
    )
}


def fold_title(text):
    """A title as the title rules compare it: without case or accents, a hyphen or underscore inside a word counted
    for nothing, and a technology written as one word, so front-end, front_end, front end and frontend are one word."""
    return COMPOUND_PATTERN.sub(lambda match: match.group(0).replace(" ", ""), GLUED.sub("", fold(text)))


def title_has(title, word):
    """Whether a title contains a word or a phrase as whole words, in any spelling fold_title accepts."""
    phrase = fold_title(word).lstrip(".")
    return bool(phrase) and re.search(WHOLE_WORD.format(re.escape(phrase)), fold_title(title)) is not None


def first_word_in(title, words):
    """The first of the words that a title contains, or None."""
    return next((word for word in words if title_has(title, word)), None)


def levels_of_title(title):
    """The levels a title names, on the ladder."""
    folded = fold_title(title)
    return {
        level for level, words in LEVEL_WORDS.items()
        if any(re.search(WHOLE_WORD.format(word), folded) for word in words)
    }


def levels_of_tag(tag, table=()):
    """The levels a board's own level word names. With a table, the first of its words found in the tag decides;
    without one, every level word of the tag counts, management included."""
    folded = fold(tag)
    for word, level in table:
        if word in folded:
            return {level}
    found = {
        level for level, words in LEVEL_WORDS.items()
        if any(re.search(WHOLE_WORD.format(word), folded) for word in words)
    }
    if any(re.search(WHOLE_WORD.format(word), folded) for word in MANAGEMENT_WORDS):
        found.add("manager")
    return found


def level_words_for(board_levels, accepted):
    """The words to ask a board for, from the levels the owner accepts."""
    return list(dict.fromkeys(board_levels[level] for level in LEVELS if level in accepted and level in board_levels))


def language_of_code(code):
    return LANGUAGE_CODE_ALIASES.get(code, code)


def language_name(code):
    return LANGUAGE_NAMES.get(code, code)


def polish_pattern(stem):
    """A regular expression that finds a Polish adjective from its folded stem, accents or not: wlosk finds włoski."""
    return "".join(f"[{POLISH_ACCENTS[letter]}]" if letter in POLISH_ACCENTS else letter for letter in stem)


def region_words(regions):
    """The words a location uses to say that a remote role is open in one of these regions."""
    return [word for region in regions for word in REGIONS.get(region, ("", ()))[1]]
