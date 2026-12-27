import re
import unicodedata

SOLID_LETTERS = {
    "ł": "l", "Ł": "L", "ø": "o", "Ø": "O", "đ": "d", "Đ": "D", "ß": "ss", "æ": "ae", "Æ": "AE", "œ": "oe", "Œ": "OE",
    "ı": "i", "ŧ": "t", "Ŧ": "T",
}

LEVELS = ("trainee", "junior", "mid", "senior", "lead", "expert", "manager")

LEVEL_WORDS = {
    "trainee": ("trainee", "intern", "stazysta", "praktykant", "staz", "fresher"),
    "junior": ("junior", "mlodszy", "mlodsza", "assistant", "asystent", "graduate"),
    "mid": ("mid", "middle", "medium", "regular", "medior", "intermediate"),
    "senior": ("senior", "starszy", "starsza"),
    "lead": ("lead",),
    "expert": ("expert", "ekspert", "staff", "principal"),
}
# Management is a role in a title ("Project Manager", "Kierownik Projektu"), not a level: it counts
# when a board gives it as the level of a role.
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
# No board knows "middle". Bulldogjob writes mid as "medium" in its address: "mid" and "middle"
# there return no role at all.
NOFLUFFJOBS_LEVELS = {"trainee": "trainee", "junior": "junior", "mid": "mid", "senior": "senior", "lead": "lead", "expert": "expert"}
BULLDOGJOB_LEVELS = {"trainee": "intern", "junior": "junior", "mid": "medium", "senior": "senior", "lead": "lead", "expert": "lead"}

# The search of JustJoin.it, No Fluff Jobs and Bulldogjob is not a text: each is asked for values of its own. A word of
# the Role section is asked for through the value that means it, and a word a board has no value for is not asked for there.
MOBILE_WORDS = ("mobile", "android", "ios", "flutter", "react native", "swift", "programista aplikacji mobilnych")
EMBEDDED_WORDS = ("embedded", "firmware", "rtos", "fpga", "iot", "microcontroller")
TESTER_WORDS = ("tester", "tester oprogramowania")
AUTOMATED_TESTING_WORDS = ("test automation", "sdet", "automation tester", "selenium", "cypress", "playwright", "appium")
TESTING_WORDS = ("qa", "test engineer", "testing", "quality assurance", "inżynier testów", "analityk testów", "junit", "pytest", "postman", "jest")
BACKEND_WORDS = (
    "backend", "backend developer", "java developer", "java engineer", "php developer", ".net developer", "spring", "spring boot", "django",
    "fastapi", "flask", "express", "nestjs", "laravel", "symfony", "asp.net",
)
DEVOPS_WORDS = ("devops", "sre", "site reliability", "platform engineer", "cloud engineer", "infrastructure", "kubernetes", "terraform", "inżynier devops")
ADMINISTRATOR_WORDS = ("sysadmin", "system administrator", "it administrator", "network administrator", "administrator systemów", "administrator")
BUSINESS_ANALYST_WORDS = ("business analyst", "system analyst", "requirements engineer", "analityk biznesowy", "analityk systemów")
DATA_WORDS = ("data engineer", "big data", "etl", "data warehouse", "databricks", "spark", "airflow", "dbt", "kafka", "inżynier danych")
DATA_ANALYST_WORDS = ("data analyst", "business intelligence", "bi analyst", "bi developer", "tableau", "power bi", "analityk danych")
AI_WORDS = ("ai", "ml", "data scientist", "machine learning", "ml engineer", "mlops", "deep learning", "ai engineer", "llm")
SECURITY_WORDS = ("security", "security engineer", "security analyst", "appsec", "devsecops", "pentester", "penetration tester", "cybersecurity", "security specialist")
DESIGN_WORDS = (
    "designer", "ux designer", "ui designer", "product designer", "ux/ui designer", "web designer", "user experience designer", "graphic designer",
    "projektant ux", "projektant ui", "grafik",
)
SUPPORT_WORDS = ("helpdesk", "service desk", "it support", "technical support", "support engineer")
ARCHITECT_WORDS = ("architect", "software architect", "solution architect")
MANAGEMENT_WORDS_OF_ROLE = ("product owner", "product manager", "product analyst", "project manager", "delivery manager", "program manager", "kierownik projektu")
FRONTEND_WORDS = ("frontend", "frontend developer", "programista frontend", "twórca stron internetowych", "ui developer", "web developer")
GAME_WORDS = ("unity", "unreal", "unreal engine", "game developer", "gamedev", "game programmer")
ERP_WORDS = ("erp", "sap", "konsultant sap")
# The categories of JustJoin.it are technologies, and it files a frontend or a Node.js role under javascript.
JUSTJOIN_CATEGORIES = {
    "javascript": (
        "javascript", "typescript", "react", "next.js", "node.js", "vue", "nuxt", "angular", "angularjs", "svelte", "javascript developer",
        "typescript developer", "express", "nestjs",
    ) + FRONTEND_WORDS,
    "php": ("php", "laravel", "symfony", "php developer"),
    "ruby": ("ruby", "rails"),
    "python": ("python", "django", "fastapi", "flask"),
    "java": ("java", "spring", "spring boot", "java developer", "java engineer"),
    "net": (".net", "c#", "asp.net", ".net developer"),
    "scala": ("scala",),
    "c": ("c", "c++"),
    "go": ("go",),
    "mobile": MOBILE_WORDS,
    "testing": TESTING_WORDS + TESTER_WORDS + AUTOMATED_TESTING_WORDS,
    "devops": DEVOPS_WORDS,
    "admin": ADMINISTRATOR_WORDS,
    "security": SECURITY_WORDS,
    "data": DATA_WORDS,
    "analytics": DATA_ANALYST_WORDS + BUSINESS_ANALYST_WORDS,
    "ai": AI_WORDS,
    "architecture": ARCHITECT_WORDS,
    "erp": ERP_WORDS,
    "pm": MANAGEMENT_WORDS_OF_ROLE + ("scrum master", "agile coach"),
    "ux": DESIGN_WORDS,
    "game": GAME_WORDS,
    "support": SUPPORT_WORDS,
}
# The categories of No Fluff Jobs are kinds of a role.
NOFLUFFJOBS_CATEGORIES = {
    "backend": BACKEND_WORDS,
    "frontend": FRONTEND_WORDS + ("javascript developer", "typescript developer", "react", "vue", "angular", "angularjs", "svelte", "nuxt", "next.js"),
    "fullstack": ("full stack",),
    "mobile": MOBILE_WORDS,
    "embedded": EMBEDDED_WORDS,
    "testing": TESTING_WORDS + TESTER_WORDS + AUTOMATED_TESTING_WORDS,
    "devops": DEVOPS_WORDS,
    "sys-administrator": ADMINISTRATOR_WORDS,
    "agile": ("agile", "agile coach", "scrum master"),
    "ux": DESIGN_WORDS,
    "project-manager": MANAGEMENT_WORDS_OF_ROLE,
    "business-analyst": BUSINESS_ANALYST_WORDS,
    "security": SECURITY_WORDS,
    "data": DATA_WORDS + DATA_ANALYST_WORDS,
    "ai": AI_WORDS,
    "support": SUPPORT_WORDS,
    "architecture": ARCHITECT_WORDS,
}
# Bulldogjob files a role under a specialization and tags it with technologies: the role words name the one and the
# technology words the other. A technology is asked for by a tag seen on the board, as a tag it does not know returns no role.
BULLDOGJOB_SPECIALIZATIONS = (
    "administrator", "ai", "analyst", "architect", "automation_tester", "backend", "big_data", "data", "designer", "devops", "embedded", "erp",
    "frontend", "fullstack", "gamedev", "mobile", "project_manager", "qa", "scrum_master", "security", "support", "tech_lead", "tester",
)
BULLDOGJOB_ROLES = {
    "frontend": FRONTEND_WORDS + ("javascript developer", "typescript developer", "vue", "svelte"),
    "fullstack": ("full stack",),
    "backend": BACKEND_WORDS,
    "mobile": MOBILE_WORDS,
    "embedded": EMBEDDED_WORDS,
    "qa": TESTING_WORDS,
    "tester": TESTER_WORDS,
    "automation_tester": AUTOMATED_TESTING_WORDS,
    "devops": DEVOPS_WORDS,
    "administrator": ADMINISTRATOR_WORDS,
    "scrum_master": ("scrum master", "agile coach"),
    "project_manager": MANAGEMENT_WORDS_OF_ROLE,
    "analyst": BUSINESS_ANALYST_WORDS,
    "designer": DESIGN_WORDS,
    "architect": ARCHITECT_WORDS,
    "tech_lead": ("tech lead", "technical lead"),
    "security": SECURITY_WORDS,
    "data": DATA_WORDS + DATA_ANALYST_WORDS,
    "ai": AI_WORDS,
    "gamedev": GAME_WORDS,
    "support": SUPPORT_WORDS,
    "erp": ERP_WORDS,
}
BULLDOGJOB_SKILLS = {
    "React": ("react",), "Angular": ("angular",), "JavaScript": ("javascript",), "TypeScript": ("typescript",), "Java": ("java",), "Python": ("python",),
    "C#": ("c#",), "C++": ("c++",), "PHP": ("php",), "Go": ("go",), "Kotlin": ("kotlin",),
}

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
LANGUAGE_CODE_ALIASES = {"ua": "uk"}
LANGUAGE_NAMES = {code: names[0].capitalize() for code, (names, _) in LANGUAGES.items()}

# Where a remote role may be done from: the name of a region and the words a location uses to say it.
REGIONS = {
    "poland": ("Poland", ("poland", "polska")),
    "europe": ("Europe", ("europe", "european", "emea", "eu", "eea")),
    "worldwide": ("Worldwide", ("worldwide", "global", "anywhere", "international", "world")),
}

# A short name is read as the name itself in every list, the titles of the Role section included:
# Node is Node.js and JS is JavaScript.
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

PLACE_WORDS = (
    {"remote", "hybrid", "onsite", "office", "poland", "polska", "krakow", "warsaw", "wroclaw"}
    | {word for _, words in REGIONS.values() for word in words}
)

TITLE_SYNONYMS = {
    "developer": "engineer", "programmer": "engineer", "programista": "engineer", "inzynier": "engineer", "csharp": "c#",
}
# The identity names the statuses stored in the dashboard, so a change here goes with a migration of
# the stored identities.
SHORT_TITLE_WORDS = {"3d", "ai", "ar", "bi", "c", "c#", "go", "js", "ml", "qa", "ts", "ui", "ux", "vr"}

# Pracuj.pl and theprotocol.it are read by how their word starts, a career page by a word its
# interval holds ("per-year-salary", "1 YEAR"). SolidJobs is read in months, the one period it has
# been seen to give.
NOFLUFFJOBS_PERIODS = {"Month": "mo", "Hour": "h", "Day": "day", "Year": "yr"}
JUSTJOIN_PERIODS = {"month": "mo", "hour": "h", "day": "day", "year": "yr"}
SOLIDJOBS_PERIODS = {"Month": "mo"}
BULLDOGJOB_PERIODS = {"month": "mo", "hour": "h", "day": "day", "year": "yr"}
PRACUJ_PERIODS = {"godz": "h", "h": "h", "mies": "mo", "mc": "mo", "dzi": "day", "rok": "yr"}
PROTOCOL_PERIODS = {"mies": "mo", "month": "mo", "godz": "h", "hour": "h", "dzi": "day", "day": "day", "rok": "yr", "year": "yr"}
CAREER_PERIODS = (("year", "yr"), ("annual", "yr"), ("month", "mo"), ("hour", "h"), ("daily", "day"), ("day", "day"))
FEED_PERIODS = {"/hr": "h", "/hour": "h", "/h": "h", "/day": "day", "/yr": "yr", "/year": "yr", "/mo": "mo", "/month": "mo"}
# The codes are PLN and those the central bank gives a rate for, but PHP, which in an ad names the
# language far more often than the peso.
CURRENCY_CODES = (
    "PLN", "USD", "EUR", "GBP", "CHF", "CAD", "AUD", "NZD", "SEK", "NOK", "DKK", "ISK", "CZK", "HUF", "RON", "BGN", "UAH",
    "TRY", "ILS", "JPY", "CNY", "HKD", "SGD", "KRW", "INR", "IDR", "MYR", "THB", "ZAR", "BRL", "MXN", "CLP",
)
CURRENCY_SYMBOLS = {"$": "USD", "€": "EUR", "£": "GBP", "₹": "INR"}
CONTRACT_LABELS = {
    "b2b": "B2B",
    "permanent": "UoP",
    "mandate_contract": "Zlecenie",
    "zlecenie": "Zlecenie",
    "b2b_permanent": "B2B/UoP",
}
PROTOCOL_CONTRACTS = {0: "UoP", 1: "Zlecenie", 2: "Zlecenie", 3: "B2B"}

# The + or # sticks to the end, so C++ and C# stay whole.
WORD = re.compile(r"[a-z0-9]+[+#]*")
JOINED_WORDS = 3
BRACKETS = re.compile(r"\([^)]*\)|\[[^\]]*\]")
POLISH_ACCENTS = {"a": "aą", "c": "cć", "e": "eę", "l": "lł", "n": "nń", "o": "oó", "s": "sś", "z": "zźż"}


def fold_text(text):
    decomposed = unicodedata.normalize("NFKD", text or "")
    plain = "".join(SOLID_LETTERS.get(character, character) for character in decomposed)
    return "".join(character for character in plain if character.isascii())


def fold(text):
    return fold_text(text).lower()


def tokens(text):
    return WORD.findall(fold(text))


def spell_key(word):
    """src/core/utils/wordKey of the dashboard is this function, and a test compares the two."""
    return "".join(tokens(word))


def key(word):
    result = spell_key(word)
    # A short name can lead to another: react js is reactjs, which is react.
    for _ in range(3):
        other = SHORT_NAMES.get(result, result)
        if other == result:
            break
        result = other
    return result


def join_of(words):
    return max([JOINED_WORDS] + [len(tokens(word)) for word in words])


def keys_in(text, join):
    words = tokens(text)
    return {
        key("".join(words[start:start + size]))
        for size in range(1, join + 1)
        for start in range(len(words) - size + 1)
    }


def names_in(text, words):
    """Longest first and then from a to z, so the same text gives the same list in every run."""
    found = keys_in(text, join_of(words))
    spelling = {}
    for word in words:
        spelling.setdefault(key(word), word)
    mentioned = [spelling[k] for k in spelling if k in found]
    return sorted(mentioned, key=lambda word: (-len(word), word))


def title_has(title, word):
    return bool(key(word)) and key(word) in keys_in(title, join_of([word]))


def title_has_any(title, words):
    found = keys_in(title, join_of(words))
    return any(key(word) in found for word in words)


def first_word_in(title, words):
    found = keys_in(title, join_of(words))
    return next((word for word in words if key(word) in found), None)


def levels_of_title(title):
    words = set(tokens(title))
    return {level for level, level_words in LEVEL_WORDS.items() if words.intersection(level_words)}


def levels_of_tag(tag, table=()):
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
    return list(dict.fromkeys(board_levels[level] for level in LEVELS if level in accepted and level in board_levels))


def by_key(words_of_value):
    return {key(word): value for value, words in words_of_value.items() for word in words}


JUSTJOIN_CATEGORY_OF = by_key(JUSTJOIN_CATEGORIES)
NOFLUFFJOBS_CATEGORY_OF = by_key(NOFLUFFJOBS_CATEGORIES)
BULLDOGJOB_ROLE_OF = by_key(BULLDOGJOB_ROLES)
BULLDOGJOB_SKILL_OF = by_key(BULLDOGJOB_SKILLS)


def board_values(value_of_word, words):
    """The values a board is asked for, in the order of the words, each once."""
    values = []
    for word in words:
        value = value_of_word.get(key(word))
        if value and value not in values:
            values.append(value)
    return values


def language_of_code(code):
    return LANGUAGE_CODE_ALIASES.get(code, code)


def language_name(code):
    return LANGUAGE_NAMES.get(code, code)


def polish_pattern(stem):
    return "".join(f"[{POLISH_ACCENTS[letter]}]" if letter in POLISH_ACCENTS else letter for letter in stem)


def region_words(regions):
    return [word for region in regions for word in REGIONS.get(region, ("", ()))[1]]


# A must that names a language is read by the language rule instead, so it is not listed here.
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
