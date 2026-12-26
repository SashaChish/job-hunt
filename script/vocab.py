"""The words the rules share: how a word is read, levels, languages, skills and places. The owner ticks a level and a
language, and this module knows how each board, each title and each ad spells them. Standard library only, like the rest
of the script."""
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

# What a technology is also called: its short name, as key reads a name. So Node is Node.js and JS is JavaScript in
# every list, the titles of the Role section included.
SHORT_NAMES = {
    "js": "javascript", "ts": "typescript", "reactjs": "react",
    "next": "nextjs", "node": "nodejs", "vuejs": "vue",
    "html5": "html", "css3": "css", "tailwind": "tailwindcss", "materialui": "mui",
    "restapi": "rest", "restapis": "rest", "restful": "rest",
    "postgres": "postgresql", "psql": "postgresql", "k8s": "kubernetes", "dotnet": "net",
    "amazonwebservices": "aws", "googlecloudplatform": "gcp",
    "csharp": "c#", "expressjs": "express", "nest": "nestjs", "mongo": "mongodb",
    "artificialintelligence": "ai", "machinelearning": "ml",
}

# Words of a title that say where a role is and not what it is.
PLACE_WORDS = (
    {"remote", "hybrid", "onsite", "office", "poland", "polska", "krakow", "warsaw", "wroclaw"}
    | {word for _, words in REGIONS.values() for word in words}
)

TITLE_SYNONYMS = {
    "developer": "engineer", "programmer": "engineer", "programista": "engineer", "inzynier": "engineer", "csharp": "c#",
}
# The words of a title under three letters that the identity of a role keeps, as they say what the role is: "Senior JS
# Developer" and "Senior QA Engineer" at one company are two roles. The identity names the statuses stored, so a change
# here goes with a migration of the stored identities.
SHORT_TITLE_WORDS = {"3d", "ai", "ar", "bi", "c", "c#", "go", "js", "ml", "qa", "ts", "ui", "ux", "vr"}

# How each board writes the period of a pay figure, as the periods of pay.py: "mo", "h", "day" and "yr". Pracuj.pl
# and theprotocol.it are read by how their word starts, a career page by a word its interval holds ("per-year-salary",
# "1 YEAR"). SolidJobs is read in months, the one period it has been seen to give.
NOFLUFFJOBS_PERIODS = {"Month": "mo", "Hour": "h", "Day": "day", "Year": "yr"}
JUSTJOIN_PERIODS = {"month": "mo", "hour": "h", "day": "day", "year": "yr"}
SOLIDJOBS_PERIODS = {"Month": "mo"}
BULLDOGJOB_PERIODS = {"month": "mo", "hour": "h", "day": "day", "year": "yr"}
PRACUJ_PERIODS = {"godz": "h", "h": "h", "mies": "mo", "mc": "mo", "dzi": "day", "rok": "yr"}
PROTOCOL_PERIODS = {"mies": "mo", "month": "mo", "godz": "h", "hour": "h", "dzi": "day", "day": "day", "rok": "yr", "year": "yr"}
CAREER_PERIODS = (("year", "yr"), ("annual", "yr"), ("month", "mo"), ("hour", "h"), ("daily", "day"), ("day", "day"))
# How a feed of jobs writes the period after a pay figure.
FEED_PERIODS = {"/hr": "h", "/hour": "h", "/h": "h", "/day": "day", "/yr": "yr", "/year": "yr", "/mo": "mo", "/month": "mo"}
# The currencies a pay figure of a feed is read in: by its code, in capitals, or by its sign. The codes are PLN and
# those the central bank gives a rate for, but PHP, which in an ad names the language far more often than the peso.
CURRENCY_CODES = (
    "PLN", "USD", "EUR", "GBP", "CHF", "CAD", "AUD", "NZD", "SEK", "NOK", "DKK", "ISK", "CZK", "HUF", "RON", "BGN", "UAH",
    "TRY", "ILS", "JPY", "CNY", "HKD", "SGD", "KRW", "INR", "IDR", "MYR", "THB", "ZAR", "BRL", "MXN", "CLP",
)
CURRENCY_SYMBOLS = {"$": "USD", "€": "EUR", "£": "GBP", "₹": "INR"}
# What the report calls a contract, from the word or the number a board gives it.
CONTRACT_LABELS = {
    "b2b": "B2B",
    "permanent": "UoP",
    "mandate_contract": "Zlecenie",
    "zlecenie": "Zlecenie",
    "b2b_permanent": "B2B/UoP",
}
PROTOCOL_CONTRACTS = {0: "UoP", 1: "Zlecenie", 2: "Zlecenie", 3: "B2B"}

# A word of a text: letters and digits, with the + or # stuck to its end, so C++ and C# stay whole.
WORD = re.compile(r"[a-z0-9]+[+#]*")
# The most words of a text that may be written as one name: front end, full stack, amazon web services.
JOINED_WORDS = 3
BRACKETS = re.compile(r"\([^)]*\)|\[[^\]]*\]")
POLISH_ACCENTS = {"a": "aą", "c": "cć", "e": "eę", "l": "lł", "n": "nń", "o": "oó", "s": "sś", "z": "zźż"}


def fold_text(text):
    """Text without accents, so "Kraków" and "Krakow" are one word. The case stays."""
    decomposed = unicodedata.normalize("NFKD", text or "")
    plain = "".join(SOLID_LETTERS.get(character, character) for character in decomposed)
    return "".join(character for character in plain if character.isascii())


def fold(text):
    """Text without case or accents."""
    return fold_text(text).lower()


def tokens(text):
    """The words of a text as the rules compare them: without case or accents, and with nothing between the letters.
    "Senior Front-end Developer (Node.js)" is senior, front, end, developer, node, js."""
    return WORD.findall(fold(text))


def spell_key(word):
    """A word as one key, however it is spelled: its words joined. front-end, front end, front_end, FrontEnd and
    frontend are one key. src/core/utils/wordKey of the dashboard is this function, and a test compares the two."""
    return "".join(tokens(word))


def key(word):
    """The key of a technology: its spelling key, with its short names. React.js, ReactJS, react js and React are one
    key; so are Node and Node.js, and K8s and Kubernetes."""
    result = spell_key(word)
    # A short name can lead to another: react js is reactjs, which is react.
    for _ in range(3):
        other = SHORT_NAMES.get(result, result)
        if other == result:
            break
        result = other
    return result


def join_of(words):
    """How many words of a text may be one name: at least JOINED_WORDS, more when a stored word has more."""
    return max([JOINED_WORDS] + [len(tokens(word)) for word in words])


def keys_in(text, join):
    """The keys of every stretch of 1 to `join` words of a text, so that "front end" and "frontend" give the same."""
    words = tokens(text)
    return {
        key("".join(words[start:start + size]))
        for size in range(1, join + 1)
        for start in range(len(words) - size + 1)
    }


def names_in(text, words):
    """The words of a list that a text holds, each once, longest first and then from a to z, so the same text gives
    the same list in every run. A word is found however it is spelled, and by its short names."""
    found = keys_in(text, join_of(words))
    spelling = {}
    for word in words:
        spelling.setdefault(key(word), word)
    mentioned = [spelling[k] for k in spelling if k in found]
    return sorted(mentioned, key=lambda word: (-len(word), word))


def title_has(title, word):
    """Whether a title contains a word or a phrase as whole words, however it is spelled."""
    return bool(key(word)) and key(word) in keys_in(title, join_of([word]))


def title_has_any(title, words):
    """Whether a title contains one of the words."""
    found = keys_in(title, join_of(words))
    return any(key(word) in found for word in words)


def first_word_in(title, words):
    """The first of the words that a title contains, or None."""
    found = keys_in(title, join_of(words))
    return next((word for word in words if key(word) in found), None)


def levels_of_title(title):
    """The levels a title names, on the ladder."""
    words = set(tokens(title))
    return {level for level, level_words in LEVEL_WORDS.items() if words.intersection(level_words)}


def levels_of_tag(tag, table=()):
    """The levels a board's own level word names. With a table, the first of its words found in the tag decides;
    without one, every level word of the tag counts, management included."""
    folded = fold(tag)
    for word, level in table:
        if word in folded:
            return {level}
    words = set(tokens(tag))
    found = {level for level, level_words in LEVEL_WORDS.items() if words.intersection(level_words)}
    if words.intersection(MANAGEMENT_WORDS):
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


# Skills that say nothing about a stack, English and Polish. A must that names a language is read by the language
# rule instead, so it is not listed here.
SOFT_SKILLS = {
    spell_key(word) for word in (
        "communication", "communication skills", "komunikatywność", "komunikacja", "teamwork", "team player",
        "praca w zespole", "praca zespołowa", "collaboration", "interpersonal skills", "problem solving",
        "rozwiązywanie problemów", "analytical thinking", "analityczne myślenie", "time management",
        "zarządzanie czasem", "attention to detail", "dokładność", "proactivity", "proactive", "samodzielność",
        "independence", "responsibility", "odpowiedzialność", "eager to learn", "chęć uczenia się", "kreatywność",
        "creativity",
    )
}
