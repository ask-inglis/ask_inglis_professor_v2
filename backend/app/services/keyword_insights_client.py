"""Fetch and strictly validate the chatbot's keyword Insights report.

The chatbot is trusted, but this check makes sure nothing except counts, anatomy terms and lecture names
can ever reach the browser, even if the chatbot changes by mistake.
"""

import re
from datetime import date
from typing import Any

from app.services.student_feedback_client import (
    FeedbackClientError,
    get_student_feedback_client,
)

ALLOWED_WEEKS = (4, 8, 12)

_TOP_KEYS = {
    "status", "weeks", "period_start", "period_end", "reporting_basis",
    "total_questions", "min_count", "incomplete", "keywords", "lectures",
    "quiz", "dissection", "gaps", "weekly", "privacy",
}
_TERM = re.compile(r"[a-z][a-z '\-]{1,38}[a-z]")
# Lecture names come from the professor's own note file names. Block emails, brackets and markup only.
_LECTURE = re.compile(r"[^@<>\[\]\x00-\x1f]{3,100}")


def _int(value: Any, maximum: int = 10_000_000) -> int:
    if type(value) is not int or not 0 <= value <= maximum:
        raise FeedbackClientError("Invalid Insights number")
    return value


def _iso_date(value: Any) -> date:
    try:
        return date.fromisoformat(value)
    except (TypeError, ValueError) as exc:
        raise FeedbackClientError("Invalid Insights date") from exc


def _term_rows(rows: Any, total: int) -> None:
    if not isinstance(rows, list) or len(rows) > 15:
        raise FeedbackClientError("Invalid Insights keywords")
    for row in rows:
        if (
            not isinstance(row, dict)
            or set(row) != {"term", "mentions"}
            or not isinstance(row["term"], str)
            or not _TERM.fullmatch(row["term"])
        ):
            raise FeedbackClientError("Invalid Insights keyword")
        if _int(row["mentions"]) > total:
            raise FeedbackClientError("Invalid Insights keyword count")


def validate_keyword_insights(data: Any, weeks: int) -> dict[str, Any]:
    if not isinstance(data, dict) or set(data) != _TOP_KEYS:
        raise FeedbackClientError("Unexpected Insights response")
    if data["status"] != "keyword_insights" or data["weeks"] != weeks:
        raise FeedbackClientError("Unexpected Insights status")
    if data["reporting_basis"] != "mentions_in_masked_chat_logs_not_students":
        raise FeedbackClientError("Unexpected Insights reporting basis")

    privacy = data["privacy"]
    if (
        not isinstance(privacy, dict)
        or set(privacy) != {"individual_data_exposed", "raw_text_returned", "message"}
        or privacy["individual_data_exposed"] is not False
        or privacy["raw_text_returned"] is not False
        or not isinstance(privacy["message"], str)
        or len(privacy["message"]) > 300
    ):
        raise FeedbackClientError("Insights privacy validation failed")

    start, end = _iso_date(data["period_start"]), _iso_date(data["period_end"])
    if start > end or (end - start).days > 7 * 12:
        raise FeedbackClientError("Invalid Insights period")
    total = _int(data["total_questions"])
    _int(data["min_count"], 1000)
    if type(data["incomplete"]) is not bool:
        raise FeedbackClientError("Invalid Insights flag")

    _term_rows(data["keywords"], total)
    for name in ("quiz", "dissection"):
        block = data[name]
        if not isinstance(block, dict) or set(block) != {"requests", "topics"}:
            raise FeedbackClientError("Invalid Insights block")
        if _int(block["requests"]) > total:
            raise FeedbackClientError("Invalid Insights request count")
        _term_rows(block["topics"], total)

    gaps = data["gaps"]
    if not isinstance(gaps, list) or len(gaps) > 15:
        raise FeedbackClientError("Invalid Insights gaps")
    for row in gaps:
        if not isinstance(row, dict) or set(row) != {"term", "weeks", "mentions"}:
            raise FeedbackClientError("Invalid Insights gap")
        if not isinstance(row["term"], str) or not _TERM.fullmatch(row["term"]):
            raise FeedbackClientError("Invalid Insights gap term")
        if _int(row["weeks"], 12) < 1 or _int(row["mentions"]) > total:
            raise FeedbackClientError("Invalid Insights gap count")

    lectures = data["lectures"]
    if not isinstance(lectures, list) or len(lectures) > 10:
        raise FeedbackClientError("Invalid Insights lectures")
    for row in lectures:
        if (
            not isinstance(row, dict)
            or set(row) != {"lecture", "answers"}
            or not isinstance(row["lecture"], str)
            or not _LECTURE.fullmatch(row["lecture"])
        ):
            raise FeedbackClientError("Invalid Insights lecture")
        _int(row["answers"])

    weekly = data["weekly"]
    if not isinstance(weekly, list) or len(weekly) != weeks:
        raise FeedbackClientError("Invalid Insights weekly data")
    for row in weekly:
        if not isinstance(row, dict) or set(row) != {"week_start", "questions"}:
            raise FeedbackClientError("Invalid Insights week")
        _iso_date(row["week_start"])
        _int(row["questions"])

    return data


def fetch_keyword_insights(weeks: int = 4) -> dict[str, Any]:
    if type(weeks) is not int or weeks not in ALLOWED_WEEKS:
        raise ValueError("weeks must be 4, 8 or 12")
    client = get_student_feedback_client()
    if client.is_mock:
        raise FeedbackClientError("Live Student Chatbot is required for Insights")
    return validate_keyword_insights(
        client._request("GET", f"/admin/insights/keywords?weeks={weeks}"), weeks
    )