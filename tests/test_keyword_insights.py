import copy
import sys
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "backend"))

from app.services.keyword_insights_client import (  # noqa: E402
    fetch_keyword_insights,
    validate_keyword_insights,
)
from app.services.student_feedback_client import FeedbackClientError  # noqa: E402

GOOD = {
    "status": "keyword_insights",
    "weeks": 4,
    "period_start": "2026-11-09",
    "period_end": "2026-11-30",
    "reporting_basis": "mentions_in_masked_chat_logs_not_students",
    "total_questions": 40,
    "min_count": 5,
    "incomplete": False,
    "keywords": [{"term": "median nerve", "mentions": 12}],
    "lectures": [{"lecture": "Upper Limb Lecture", "answers": 20}],
    "quiz": {"requests": 6, "topics": [{"term": "femur", "mentions": 5}]},
    "dissection": {"requests": 5, "topics": [{"term": "deltoid", "mentions": 5}]},
    "gaps": [{"term": "femur", "weeks": 3, "mentions": 9}],
    "weekly": [{"week_start": f"2026-11-{d}", "questions": 10} for d in ("09", "16", "23", "30")],
    "privacy": {
        "individual_data_exposed": False,
        "raw_text_returned": False,
        "message": "Counts only.",
    },
}


class KeywordInsightsValidationTests(unittest.TestCase):
    def test_good_response_passes(self):
        self.assertEqual(validate_keyword_insights(copy.deepcopy(GOOD), 4), GOOD)

    def test_extra_field_rejected(self):
        bad = copy.deepcopy(GOOD)
        bad["sessions"] = ["abc"]
        with self.assertRaises(FeedbackClientError):
            validate_keyword_insights(bad, 4)

    def test_extra_field_in_row_rejected(self):
        bad = copy.deepcopy(GOOD)
        bad["keywords"][0]["question"] = "where is my email"
        with self.assertRaises(FeedbackClientError):
            validate_keyword_insights(bad, 4)

    def test_unsafe_term_or_lecture_rejected(self):
        for term in ("Median Nerve", "a@b.com", "call 5551234567", "x"):
            bad = copy.deepcopy(GOOD)
            bad["keywords"][0]["term"] = term
            with self.assertRaises(FeedbackClientError, msg=term):
                validate_keyword_insights(bad, 4)
        bad = copy.deepcopy(GOOD)
        bad["lectures"][0]["lecture"] = "me@school.edu"
        with self.assertRaises(FeedbackClientError):
            validate_keyword_insights(bad, 4)

    def test_new_blocks_are_checked(self):
        for path, value in (("quiz", {"requests": 1}), ("gaps", [{"term": "a@b.com", "weeks": 3, "mentions": 9}]),
                            ("dissection", {"requests": 999, "topics": []})):
            bad = copy.deepcopy(GOOD)
            bad[path] = value
            with self.assertRaises(FeedbackClientError, msg=path):
                validate_keyword_insights(bad, 4)
        bad = copy.deepcopy(GOOD)
        bad["quiz"]["topics"][0]["question"] = "x"
        with self.assertRaises(FeedbackClientError):
            validate_keyword_insights(bad, 4)

    def test_privacy_flags_must_be_false(self):
        for key in ("individual_data_exposed", "raw_text_returned"):
            bad = copy.deepcopy(GOOD)
            bad["privacy"][key] = True
            with self.assertRaises(FeedbackClientError):
                validate_keyword_insights(bad, 4)

    def test_bad_numbers_and_week_count_rejected(self):
        bad = copy.deepcopy(GOOD)
        bad["keywords"][0]["mentions"] = True
        with self.assertRaises(FeedbackClientError):
            validate_keyword_insights(bad, 4)
        bad = copy.deepcopy(GOOD)
        bad["keywords"][0]["mentions"] = 999
        with self.assertRaises(FeedbackClientError):
            validate_keyword_insights(bad, 4)
        bad = copy.deepcopy(GOOD)
        bad["weekly"].pop()
        with self.assertRaises(FeedbackClientError):
            validate_keyword_insights(bad, 4)
        with self.assertRaises(FeedbackClientError):
            validate_keyword_insights(copy.deepcopy(GOOD), 8)  # weeks mismatch

    def test_weeks_checked_before_any_request(self):
        for bad in (0, 5, 26, "4", None, True):
            with self.assertRaises(ValueError):
                fetch_keyword_insights(bad)

    def test_mock_mode_refused(self):
        class Mock:
            is_mock = True

        with patch("app.services.keyword_insights_client.get_student_feedback_client", return_value=Mock()):
            with self.assertRaises(FeedbackClientError):
                fetch_keyword_insights(4)

    def test_live_request_is_validated(self):
        class Live:
            is_mock = False

            def _request(self, method, path):
                assert (method, path) == ("GET", "/admin/insights/keywords?weeks=4")
                return copy.deepcopy(GOOD)

        with patch("app.services.keyword_insights_client.get_student_feedback_client", return_value=Live()):
            self.assertEqual(fetch_keyword_insights(4)["total_questions"], 40)


if __name__ == "__main__":
    unittest.main()
