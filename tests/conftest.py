"""Options for every pytest run here. They live at the top of tests/ because pytest reads options
only from a conftest it loads at startup, whichever folder or file the run names."""


def pytest_addoption(parser):
    parser.addoption('--engine', choices=['both', 'webkit', 'chromium'], default='both',
                     help='the browser tests: run them in one engine only (default: both)')
