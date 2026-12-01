import { useEffect, useState, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import "./ProfessorInsights.css";
import { adaptApprovedInsights } from "../utils/insightsReportAdapter";

const API_URL =
  import.meta.env.VITE_PROFESSOR_API_URL ||
  (import.meta.env.DEV
    ? "http://127.0.0.1:8000"
    : window.location.origin);

const sections = [
  {
    id: "frequently_asked_topics",
    icon: "◈",
    title: "Frequently Asked Topics",
    description: "Discover the anatomy topics students revisit most often.",
  },
  {
    id: "quiz_performance",
    icon: "◎",
    title: "Quiz Performance",
    description: "Identify lectures with higher incorrect-answer rates.",
  },
  {
    id: "dissection_guides",
    icon: "▤",
    title: "Dissection Guide Analytics",
    description: "Understand which dissection guides need additional support.",
  },
  {
    id: "learning_gaps",
    icon: "◇",
    title: "Learning Gaps",
    description: "Highlight recurring areas of difficulty for teaching review.",
  },
];

export default function ProfessorInsights() {
  const navigate = useNavigate();

  const [weeks, setWeeks] = useState(4);
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [realPreview, setRealPreview] = useState(null);

  // Approved production data takes priority over local preview.
  const approvedCharts = adaptApprovedInsights(report);
  const chartData = approvedCharts ||
    (import.meta.env.DEV ? realPreview : null);
  const [previewError, setPreviewError] = useState("");

  useEffect(() => {
    const controller = new AbortController();

    async function loadInsights() {
      setLoading(true);
      setError("");

      try {
        const token = localStorage.getItem("professor_token");

        if (!token) {
          navigate("/", { replace: true });
          return;
        }

        const response = await fetch(
          `${API_URL}/professor/insights/summary?weeks=${weeks}`,
          {
            headers: {
              Authorization: `Bearer ${token}`,
            },
            signal: controller.signal,
          }
        );

        if (response.status === 401) {
          navigate("/", { replace: true });
          return;
        }

        if (!response.ok) {
          throw new Error("Unable to load Insights at this time.");
        }

        const data = await response.json();

        const withheld =
          data?.status === "insufficient_anonymous_data" &&
          data?.privacy?.contributor_verification === "unavailable";

        const approved = adaptApprovedInsights(data);

        const snapshot =
          data?.status === "reviewed_snapshot_candidate" &&
          data?.weeks_requested === 4 &&
          data?.privacy?.contributor_verification === "not_applicable" &&
          data?.privacy?.reporting_basis ===
            "interaction_activity_not_students";

        if (
          data?.privacy?.individual_data_exposed !== false ||
          (!withheld && !snapshot && !approved)
        ) {
          throw new Error("Unexpected Insights privacy response.");
        }

        setReport(data);
      } catch (err) {
        if (err.name !== "AbortError") {
          setError(err.message || "Insights are temporarily unavailable.");
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }

    loadInsights();
    return () => controller.abort();
  }, [weeks, navigate]);

  const loadRealPreview = useCallback(async () => {
    setPreviewError("");
    try {
      const token = localStorage.getItem("professor_token");
      if (!token) throw new Error("Professor login required");

      const response = await fetch(
        `${API_URL}/professor/insights/local-preview`,
        { headers: { Authorization: `Bearer ${token}` } }
      );

      if (!response.ok) throw new Error("Local preview unavailable");

      const data = await response.json();

      if (data.status !== "internal_preview_only") {
        throw new Error("Unexpected preview response");
      }

      setRealPreview(data);
    } catch (error) {
      setPreviewError(error.message);
    }
  }, []);

  useEffect(() => {
    if (!import.meta.env.DEV) return;
    loadRealPreview();
  }, [loadRealPreview]);

  return (
    <div className="pi-page">
      <div className="pi-shell">
        <header className="pi-header">
          <button
            className="pi-back"
            onClick={() => navigate("/professor")}
          >
            ← Professor Dashboard
          </button>
          <span className="pi-secure">Privacy-first analytics</span>
        </header>

        <section className="pi-hero">
          <div>
            <p className="pi-eyebrow">ASK INGLIS · PROFESSOR WORKSPACE</p>
            <h1>Learning <span>Insights</span></h1>
            <p>
              Understand learning patterns without exposing individual
              student questions, identities, or conversations.
            </p>
          </div>
          <div className="pi-hero-icon" aria-hidden="true">◉</div>
        </section>

        <section className="pi-toolbar">
          <div>
            <h2>Analytics overview</h2>
            <p>Student interaction trends and teaching opportunities</p>
          </div>

          <label>
            Time range
            <select
              value={weeks}
              onChange={(e) => setWeeks(Number(e.target.value))}
            >
              <option value={4}>Last 4 weeks</option>
              <option value={8}>Last 8 weeks</option>
              <option value={12}>Last 12 weeks</option>
              <option value={26}>Last 26 weeks</option>
            </select>
          </label>
        </section>

        {chartData && (
          <section className="pi-message" style={{ marginBottom: 20 }}>
            {import.meta.env.DEV && (
              <>
                <button type="button" onClick={loadRealPreview}>
                  Load Real Analytics Preview
                </button>
                {previewError && <p role="alert">{previewError}</p>}
              </>
            )}

            {chartData && (
              <>
              <div style={{
                display: "grid",
                gridTemplateColumns:
                  "repeat(auto-fit, minmax(min(100%, 320px), 1fr))",
                gap: 18,
                marginTop: 20
              }}>
                <section style={{
                  padding: 20,
                  background: "#102840",
                  border: "1px solid #2b4b68",
                  borderRadius: 16
                }}>
                <h2>Actual Topic Activity</h2>
                <p>Interaction bands — not unique student counts.</p>

                {chartData.topics.map((topic) => {
                  const widths = {
                    low: "25%",
                    moderate: "50%",
                    high: "75%",
                    very_high: "100%",
                  };

                  return (
                    <div key={topic.lecture} style={{ marginBottom: 16 }}>
                      <div style={{
                        display: "flex",
                        justifyContent: "space-between",
                        gap: 12,
                        marginBottom: 6
                      }}>
                        <span>{topic.lecture.replaceAll("_", " ")}</span>
                        <strong>
                          {topic.activity_level.replaceAll("_", " ").toUpperCase()}
                        </strong>
                      </div>
                      <div style={{
                        height: 10,
                        background: "#203e57",
                        borderRadius: 10,
                        overflow: "hidden"
                      }}>
                        <div style={{
                          height: "100%",
                          width: widths[topic.activity_level],
                          background: "#69d6cf",
                          borderRadius: 10
                        }} />
                      </div>
                    </div>
                  );
                })}

                </section>
                <section style={{
                  padding: 20,
                  background: "#102840",
                  border: "1px solid #2b4b68",
                  borderRadius: 16
                }}>
                <h2>Actual Quiz Engagement</h2>
                <p>Attempt bands only — not student performance rates.</p>

                {chartData.quizzes.map((quiz) => {
                  const widths = {
                    low: "25%",
                    moderate: "50%",
                    high: "75%",
                    very_high: "100%",
                  };

                  return (
                    <div key={quiz.lecture} style={{ marginBottom: 16 }}>
                      <div style={{
                        display: "flex",
                        justifyContent: "space-between",
                        gap: 12,
                        marginBottom: 6
                      }}>
                        <span>{quiz.lecture.replaceAll("_", " ")}</span>
                        <strong>
                          {quiz.attempt_level.replaceAll("_", " ").toUpperCase()}
                        </strong>
                      </div>
                      <div style={{
                        height: 10,
                        background: "#203e57",
                        borderRadius: 10,
                        overflow: "hidden"
                      }}>
                        <div style={{
                          height: "100%",
                          width: widths[quiz.attempt_level],
                          background: "#ed9c78",
                          borderRadius: 10
                        }} />
                      </div>
                    </div>
                  );
                })}
                </section>
              </div>

              <section style={{
                marginTop: 18,
                padding: 24,
                background: "#102840",
                border: "1px solid #2b4b68",
                borderRadius: 17
              }}>
                <h2>Actual Weekly Learning Activity</h2>
                <p>Real interaction activity bands across completed weeks.</p>

                {(() => {
                  const trends = chartData.weekly_trends || [];
                  const levels = { low: 1, moderate: 2, high: 3, very_high: 4 };
                  const x = (i) => 40 + i * (520 / Math.max(1, trends.length - 1));
                  const y = (level) => 190 - level * 38;

                  const formatWeek = (value) => {
                    const [year, week] = value.split("-W").map(Number);
                    const jan4 = new Date(Date.UTC(year, 0, 4));
                    const monday = new Date(jan4);
                    monday.setUTCDate(
                      jan4.getUTCDate() - ((jan4.getUTCDay() + 6) % 7)
                      + (week - 1) * 7
                    );
                    return monday.toLocaleDateString("en-US", {
                      month: "short", day: "numeric", timeZone: "UTC"
                    });
                  };

                  const points = trends
                    .map((row, i) => ({
                      x: x(i),
                      y: levels[row.activity_level]
                        ? y(levels[row.activity_level]) : null
                    }));

                  return (
                    <div style={{ marginTop: 24 }}>
                      <svg viewBox="0 0 600 230"
                        role="img"
                        aria-label="Real weekly activity bands; suppressed periods omitted"
                        style={{ width: "100%" }}>
                        {[1, 2, 3, 4].map((level) => (
                          <g key={level}>
                            <line x1="40" x2="570"
                              y1={y(level)} y2={y(level)}
                              stroke="#31516a" strokeDasharray="5 5" />
                            <text x="4" y={y(level) + 4}
                              fill="#aac9db" fontSize="11">
                              {["", "Low", "Mod", "High", "V.High"][level]}
                            </text>
                          </g>
                        ))}
                        {points.slice(1).map((p, i) => {
                          const prev = points[i];
                          return p.y !== null && prev.y !== null ? (
                            <line key={i}
                              x1={prev.x} y1={prev.y}
                              x2={p.x} y2={p.y}
                              stroke="#69d6cf" strokeWidth="3" />
                          ) : null;
                        })}
                        {points.map((p, i) => p.y !== null ? (
                          <circle key={i} cx={p.x} cy={p.y}
                            r="5" fill="#69d6cf" />
                        ) : null)}
                      </svg>
                      <div style={{
                        display: "grid",
                        gridTemplateColumns: "repeat(4, minmax(0, 1fr))",
                        gap: 8, textAlign: "center", fontSize: 12
                      }}>
                        {trends.map((row) => (
                          <div key={row.week}>
                            <strong>{formatWeek(row.week)}</strong>
                            <div style={{ color: "#aac9db" }}>
                              {row.activity_level.replaceAll("_", " ").toUpperCase()}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })()}

                <p style={{ color: "#aac9db", fontSize: 12 }}>
                  Bar heights represent activity categories, not exact
                  interaction counts. Suppressed weeks are not zero.
                </p>
              </section>
              </>
            )}
          </section>
        )}

        {loading ? (
          <div className="pi-message" role="status">
            Loading privacy-protected Insights…
          </div>
        ) : error ? (
          <div className="pi-message pi-error" role="alert">
            {error}
          </div>
        ) : report?.status === "reviewed_snapshot_candidate" ? (
          <>
            <div className="pi-privacy-banner">
              <span className="pi-lock" aria-hidden="true">♧</span>
              <div>
                <strong>Course-wide interaction summary</strong>
                <p>
                  This report describes chatbot interactions, not
                  individual students or unique student counts.
                </p>
              </div>
            </div>

            <div className="pi-stats">
              <div className="pi-stat">
                <span>Course Activity</span>
                <strong>
                  {report.course_activity?.activity_level
                    ?.replaceAll("_", " ")
                    .toUpperCase() || "Not available"}
                </strong>
                <small>
                  {report.course_activity?.period_start} to{" "}
                  {report.course_activity?.period_end}
                </small>
                <small>Four completed reporting weeks</small>
              </div>
            </div>

            {!realPreview && (
              <div className="pi-message">
                Detailed topic, quiz, and weekly statistics are
                not included in this reporting snapshot.
              </div>
            )}
          </>
        ) : (
          <>
            <div className="pi-privacy-banner">
              <span className="pi-lock" aria-hidden="true">♧</span>
              <div>
                <strong>Student privacy is protected</strong>
                <p>
                  Individual conversations are never displayed. Detailed
                  analytics stay unavailable until the minimum number of
                  contributors can be verified. The student chatbot has no
                  login, so this cannot be checked yet.
                </p>
              </div>
            </div>

            <div className="pi-stats">
              {[
                ["Questions & Topics", "Not available"],
                ["Quiz Performance", "Not available"],
                ["Guide Engagement", "Not available"],
                ["Learning Gaps", "Not available"],
              ].map(([label, value]) => (
                <div className="pi-stat" key={label}>
                  <span>{label}</span>
                  <strong>{value}</strong>
                  <small>Privacy threshold not verified</small>
                </div>
              ))}
            </div>

            <div className="pi-grid">
              {sections.map((section) => (
                <article className="pi-card" key={section.id}>
                  <div className="pi-card-title">
                    <span className="pi-card-icon">{section.icon}</span>
                    <h3>{section.title}</h3>
                  </div>
                  <p>{section.description}</p>

                  <div className="pi-empty">
                    <span className="pi-empty-symbol" aria-hidden="true">▥</span>
                    <strong>Insufficient anonymous data</strong>
                    <span>
                      Results will appear when privacy requirements
                      are satisfied.
                    </span>
                  </div>
                </article>
              ))}
            </div>

            <section className="pi-recommendations">
              <h2>Teaching Recommendations</h2>
              <p>
                Evidence-based recommendations will appear when
                sufficiently protected learning statistics are available.
              </p>
              <div className="pi-rec-empty">
                No recommendations available yet.
              </div>
            </section>

            <footer className="pi-footer">
              Selected period: {report?.weeks_requested ?? weeks} weeks ·
              Minimum contributors:{" "}
              {report?.privacy?.minimum_contributors ?? 10} ·
              No individual student data displayed
            </footer>
          </>
        )}
      </div>
    </div>
  );
}
