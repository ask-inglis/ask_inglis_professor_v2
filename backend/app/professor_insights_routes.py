"""JWT-protected Professor Insights API.

Only privacy-approved aggregate information may reach the Professor Dashboard frontend.
"""

from typing import Any, Callable

from fastapi import APIRouter, Depends, HTTPException, Query

from app.services.keyword_insights_client import fetch_keyword_insights
from app.services.student_feedback_client import FeedbackClientError


def build_professor_insights_router(
    professor_auth_dependency: Callable[..., Any],
) -> APIRouter:
    router = APIRouter(
        prefix="/professor/insights",
        tags=["Professor Insights"],
    )

    @router.get("/keywords")
    def get_keyword_insights(
        weeks: int = Query(default=4),
        professor: Any = Depends(professor_auth_dependency),
    ) -> dict[str, Any]:
        """Anatomy keyword and lecture counts from the masked chat log. No student text."""
        try:
            return fetch_keyword_insights(weeks=weeks)
        except ValueError as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc
        except FeedbackClientError as exc:
            raise HTTPException(status_code=502, detail=str(exc)) from exc

    return router
