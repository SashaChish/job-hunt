from boards import ashby, bulldogjob, greenhouse, justjoin, lever, luxoft, nofluffjobs, onlyfrontendjobs, pracuj, solidjobs, theprotocol
# Unused here: find_jobs.py reads the boards through this module alone.
from boards.common import CONNECTION_ERRORS, REQUEST_PAUSE_SECONDS, ROW_ERRORS, fetch_json, text_values

EXCHANGE_RATES_URL = "https://api.nbp.pl/api/exchangerates/tables/a/?format=json"
BOARDS = (nofluffjobs, justjoin, onlyfrontendjobs, solidjobs, bulldogjob, pracuj, theprotocol, greenhouse, lever, ashby, luxoft)

BOARD_CONSTANTS = {board.KEY: board.CONSTANTS for board in BOARDS}

SETTINGS_KEYS = (
    "greenhouse", "lever", "ashby",
    "role", "location", "pay", "level", "languages", "cv", "freshness", "companies",
)

SOURCES = {board.NAME: board.SOURCE for board in BOARDS}
