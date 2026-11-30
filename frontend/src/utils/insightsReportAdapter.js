const LEVELS = new Set(["low", "moderate", "high", "very_high"]);

export function adaptApprovedInsights(report) {
  if (
    !report ||
    report.status !== "approved_aggregate_report" ||
    report.privacy?.individual_data_exposed !== false ||
    report.privacy?.publication_approved !== true
  ) {
    return null;
  }

  const getItems = (section) =>
    Array.isArray(report[section]?.items)
      ? report[section].items
      : [];

  return {
    topics: getItems("frequently_asked_topics")
      .filter((item) =>
        typeof item.lecture === "string" &&
        LEVELS.has(item.activity_level)
      )
      .map(({ lecture, activity_level }) => ({
        lecture,
        activity_level,
      })),

    quizzes: getItems("quiz_performance")
      .filter((item) =>
        typeof item.lecture === "string" &&
        LEVELS.has(item.attempt_level)
      )
      .map(({ lecture, attempt_level }) => ({
        lecture,
        attempt_level,
      })),

    weekly_trends: getItems("weekly_trends")
      .filter((item) =>
        typeof item.week === "string" &&
        (LEVELS.has(item.activity_level) ||
          item.activity_level === "suppressed")
      )
      .map(({ week, activity_level }) => ({
        week,
        activity_level,
      })),
  };
}
