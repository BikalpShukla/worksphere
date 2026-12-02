"""Tests for the WorkSphere analytics package foundation."""

from importlib.metadata import version

from worksphere_analytics import __version__


def test_package_version_is_defined() -> None:
    assert __version__ == "0.1.0"


def test_installed_version_matches_package_version() -> None:

    assert version("worksphere-analytics") == __version__
