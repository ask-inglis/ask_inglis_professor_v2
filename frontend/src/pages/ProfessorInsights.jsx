import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import "./ProfessorInsights.css";

// On the live site the other pages reach the backend through VITE_API_BASE_URL
// (fixed at build time), so Insights must use it too.
const API_URL = (
  import.meta.env.VITE_PROFESSOR_API_URL ||
  import.meta.env.VITE_API_BASE_URL ||
  (import.meta.env.DEV ? "http://127.0.0.1:8000" : window.location.origin)
).replace(/\/$/, "");

const WEEK_OPTIONS = [4, 8, 12];

function formatDay(iso) {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

function Bars({ rows, labelKey, valueKey, unit, empty }) {
  if (!rows.length)
    return (
      <div className="pi-empty">
        <span className="pi-empty-symbol" aria-hidden="true">▥</span>
        <strong>Not enough data yet</strong>
        <span>{empty}</span>
      </div>
    );
  const max = Math.max(...rows.map((r) => r[valueKey]), 1);
  return (
    <ul className="pi-bars">
      {rows.map((r) => (
        <li key={r[labelKey]}>
          <div className="pi-bar-row">
            <span className="pi-bar-label">{r[labelKey]}</span>
            <strong>
              {r[valueKey]} {unit}
            </strong>
          </div>
          <div className="pi-bar-track">
            <div
              className="pi-bar-fill"
              style={{ width: `${Math.max(4, (r[valueKey] / max) * 100)}%` }}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}

export default function ProfessorInsights() {
  const navigate = useNavigate();
  const [weeks, setWeeks] = useState(4);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();

    async function load() {
      setLoading(true);
      setError("");
      try {
        const token = localStorage.getItem("professor_token");
        if (!token) {
          navigate("/", { replace: true });
          return;
        }
        const response = await fetch(
          `${API_URL}/professor/insights/keywords?weeks=${weeks}`,
          {
            headers: { Authorization: `Bearer ${token}` },
            signal: controller.signal,
          }
        );
        if (response.status === 401) {
          navigate("/", { replace: true });
          return;
        }
        if (!response.ok) {
          let detail = "";
          try {
            detail = (await response.json())?.detail || "";
          } catch {
            /* body was not JSON */
          }
          throw new Error(
            `Unable to load Insights (error ${response.status}${
              typeof detail === "string" && detail ? `: ${detail}` : ""
            }).`
          );
        }
        const body = await response.json();
        if (
          body?.status !== "keyword_insights" ||
          body?.privacy?.individual_data_exposed !== false ||
          body?.privacy?.raw_text_returned !== false
        ) {
          throw new Error("Unexpected Insights response.");
        }
        setData(body);
      } catch (err) {
        if (err.name !== "AbortError") {
          setData(null);
          setError(err.message || "Insights are temporarily unavailable.");
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }

    load();
    return () => controller.abort();
  }, [weeks, navigate]);

  const minNote = `Nothing has reached the minimum of ${data?.min_count ?? 5} mentions yet.`;

  const recommendations = [];
  if (data) {
    const gap = data.gaps[0];
    const quiz = data.quiz.topics[0];
    const guide = data.dissection.topics[0];
    const lecture = data.lectures[0];
    if (gap)
      recommendations.push(
        `"${gap.term}" was asked about in ${gap.weeks} different weeks. Consider revisiting it in class or in a study guide.`
      );
    if (quiz)
      recommendations.push(
        `Students request quizzes on "${quiz.term}" most (${quiz.mentions} requests). Consider adding practice questions on it.`
      );
    if (guide)
      recommendations.push(
        `"${guide.term}" is the most requested dissection guide topic (${guide.mentions} requests). Check that its guide is clear.`
      );
    if (lecture)
      recommendations.push(
        `"${lecture.lecture}" is cited in the most answers (${lecture.answers}). Check that its notes are up to date.`
      );
  }

  return (
    <div className="pi-page">
      <div className="pi-shell">
        <header className="pi-header">
          <button className="pi-back" onClick={() => navigate("/professor")}>
            ← Professor Dashboard
          </button>
          <span className="pi-secure">Privacy-first analytics</span>
        </header>

        <section className="pi-hero">
          <div>
            <p className="pi-eyebrow">ASK INGLIS · PROFESSOR WORKSPACE</p>
            <h1>
              Learning <span>Insights</span>
            </h1>
            <p>
              The anatomy terms and lectures students ask about most. No
              question, answer or conversation is ever shown.
            </p>
          </div>
          <div className="pi-hero-icon" aria-hidden="true">
            ◉
          </div>
        </section>

        <section className="pi-toolbar">
          <div>
            <h2>What students are asking about</h2>
            <p>
              {data
                ? `${formatDay(data.period_start)} – ${formatDay(data.period_end)}`
                : "Counts from the masked chat log"}
            </p>
          </div>
          <label>
            Time range
            <select
              value={weeks}
              onChange={(e) => setWeeks(Number(e.target.value))}
            >
              {WEEK_OPTIONS.map((w) => (
                <option key={w} value={w}>
                  Last {w} weeks
                </option>
              ))}
            </select>
          </label>
        </section>

        <section className="pi-privacy-banner">
          <span className="pi-lock" aria-hidden="true">
            ◈
          </span>
          <p>
            Counts are mentions, not students: the chatbot has no login, so
            the number of different students cannot be known. Terms and
            lectures with fewer than {data?.min_count ?? 5} mentions are
            hidden. Chat logs are masked for emails and long numbers, and only
            approved anatomy terms are shown.
          </p>
        </section>

        {loading && <p className="pi-message">Loading Insights…</p>}
        {error && (
          <p className="pi-message pi-error" role="alert">
            {error}
          </p>
        )}

        {data && !loading && (
          <>
            {data.incomplete && (
              <p className="pi-message">
                This period has more questions than can be counted at once, so
                the numbers below are partial.
              </p>
            )}

            <section className="pi-grid">
              <article className="pi-card">
                <div className="pi-card-title">
                  <span className="pi-card-icon" aria-hidden="true">◈</span>
                  <h3>Frequently Asked Topics</h3>
                </div>
                <p>
                  Discover the anatomy topics students revisit most often (
                  {data.total_questions} questions in this period).
                </p>
                <Bars rows={data.keywords} labelKey="term" valueKey="mentions"
                  unit="mentions" empty={minNote} />
                <h4 className="pi-subhead">Lectures cited in answers</h4>
                <Bars rows={data.lectures} labelKey="lecture" valueKey="answers"
                  unit="answers" empty={minNote} />
              </article>

              <article className="pi-card">
                <div className="pi-card-title">
                  <span className="pi-card-icon" aria-hidden="true">◎</span>
                  <h3>Quiz Performance</h3>
                </div>
                <p>
                  Quiz requests by topic ({data.quiz.requests} in this period).
                  Requests only: quiz scores are not recorded.
                </p>
                <Bars rows={data.quiz.topics} labelKey="term" valueKey="mentions"
                  unit="requests" empty={minNote} />
              </article>

              <article className="pi-card">
                <div className="pi-card-title">
                  <span className="pi-card-icon" aria-hidden="true">▤</span>
                  <h3>Dissection Guide Analytics</h3>
                </div>
                <p>
                  Dissection guide requests by topic ({data.dissection.requests}{" "}
                  in this period).
                </p>
                <Bars rows={data.dissection.topics} labelKey="term"
                  valueKey="mentions" unit="requests" empty={minNote} />
              </article>

              <article className="pi-card">
                <div className="pi-card-title">
                  <span className="pi-card-icon" aria-hidden="true">◇</span>
                  <h3>Learning Gaps</h3>
                </div>
                <p>
                  Topics asked about again in at least 3 different weeks. A
                  prompt for teaching review, not a measure of difficulty.
                </p>
                <Bars rows={data.gaps} labelKey="term" valueKey="weeks"
                  unit="weeks" empty="No topic has been asked about in 3 or more weeks yet." />
              </article>
            </section>

            <section className="pi-recommendations">
              <h2>Teaching Recommendations</h2>
              <p>
                Suggestions drawn only from the counts above. They are prompts
                to look, not conclusions.
              </p>
              {recommendations.length ? (
                <ul className="pi-rec-list">
                  {recommendations.map((r) => (
                    <li key={r}>{r}</li>
                  ))}
                </ul>
              ) : (
                <p className="pi-rec-empty">No recommendations available yet.</p>
              )}
            </section>
          </>
        )}

        <footer className="pi-footer">
          Only counts of approved anatomy terms and lecture names leave the
          chatbot. Nothing a student typed is shown.
        </footer>
      </div>
    </div>
  );
}
