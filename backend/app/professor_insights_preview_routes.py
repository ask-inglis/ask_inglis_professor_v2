"""Explicitly enabled, local-only Professor Insights preview."""

import ipaddress
import json
import os
from pathlib import Path
from typing import Any, Callable

from fastapi import APIRouter, Depends, HTTPException, Request


def build_insights_preview_router(
    professor_auth_dependency: Callable[..., Any],
) -> APIRouter:
    router = APIRouter(
        prefix="/professor/insights",
        tags=["Professor Insights Preview"],
    )

    @router.get("/local-preview")
    def local_preview(
        request: Request,
        professor: Any = Depends(professor_auth_dependency),
    ):
        client = request.client
        try:
            local_client = (
                client is not None
                and ipaddress.ip_address(client.host).is_loopback
            )
        except ValueError:
            local_client = False

        if (
            os.getenv("INSIGHTS_LOCAL_PREVIEW") != "1"
            or not local_client
        ):
            raise HTTPException(status_code=404)

        from app.services.student_feedback_client import (
            FeedbackClientError,
            get_student_feedback_client,
        )

        try:
            data = get_student_feedback_client()._request(
                "GET", "/admin/insights/live-preview"
            )
        except FeedbackClientError:
            raise HTTPException(status_code=502, detail="Live preview unavailable")

        if data.get("status") != "internal_preview_only":
            raise HTTPException(status_code=404)

        topics = data.get("topics")
        quizzes = data.get("quizzes")

        if not isinstance(topics, list) or not isinstance(quizzes, list):
            raise HTTPException(status_code=404)

        allowed = {"low", "moderate", "high", "very_high"}

        if (
            len(topics) > 15
            or len(quizzes) > 15
            or any(
                not isinstance(row, dict)
                or set(row) != {"lecture", "activity_level"}
                or not isinstance(row["lecture"], str)
                or len(row["lecture"]) > 100
                or row["activity_level"] not in allowed
                for row in topics
            )
            or any(
                not isinstance(row, dict)
                or set(row) != {"lecture", "attempt_level"}
                or not isinstance(row["lecture"], str)
                or len(row["lecture"]) > 100
                or row["attempt_level"] not in allowed
                for row in quizzes
            )
        ):
            raise HTTPException(status_code=404)

        trends = data.get("weekly_trends", [])

        if (
            not isinstance(trends, list)
            or len(trends) != 4
            or any(
                not isinstance(row, dict)
                or set(row) != {"week", "activity_level"}
                or not isinstance(row["week"], str)
                or not __import__("re").fullmatch(
                    r"[0-9]{4}-W[0-9]{2}", row["week"]
                )
                or row["activity_level"]
                not in allowed | {"suppressed"}
                for row in trends
            )
            or len({row["week"] for row in trends}) != 4
        ):
            raise HTTPException(status_code=404)

        return {
            "weekly_trends": trends,
            "status": "internal_preview_only",
            "reporting_basis": "interactions_not_unique_students",
            "topics": topics,
            "quizzes": quizzes,
        }

    return router
