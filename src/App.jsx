import { useCallback, useEffect, useState } from "react";
import WebcamCapture from "./components/WebcamCapture.jsx";
import { enrollFromBlob, loadFaceModels, recognizeFromBlob } from "./face.js";
import {
  addDescriptor,
  createStudent,
  deleteStudent,
  getStats,
  listAttendanceToday,
  listStudents,
  markAttendanceRecord,
} from "./storage.js";

const TABS = [
  { id: "mark", label: "Mark" },
  { id: "enroll", label: "Enroll" },
  { id: "records", label: "Records" },
];

const TARGET_SAMPLES = 3;

function withCounts(students) {
  return students.map((s) => ({ ...s, sample_count: s.descriptors?.length || 0 }));
}

function initials(name) {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || "")
    .join("");
}

export default function App() {
  const [tab, setTab] = useState("mark");
  const [stats, setStats] = useState(null);
  const [students, setStudents] = useState([]);
  const [records, setRecords] = useState([]);
  const [busy, setBusy] = useState(false);
  const [modelsLoading, setModelsLoading] = useState(true);
  const [flash, setFlash] = useState(null);
  const [showAddForm, setShowAddForm] = useState(false);
  const [form, setForm] = useState({ student_code: "", full_name: "" });
  const [selectedId, setSelectedId] = useState("");

  const refresh = useCallback(() => {
    const nextStudents = withCounts(listStudents());
    setStudents(nextStudents);
    setRecords(listAttendanceToday());
    setStats(getStats());
    setSelectedId((current) => {
      if (current && nextStudents.some((s) => s.id === current)) return current;
      return nextStudents[0]?.id || "";
    });
  }, []);

  useEffect(() => {
    refresh();
    loadFaceModels()
      .then(() => setModelsLoading(false))
      .catch((err) => {
        setModelsLoading(false);
        setFlash({ tone: "bad", text: err.message || "Failed to load face models." });
      });
  }, [refresh]);

  useEffect(() => {
    if (!flash) return undefined;
    const timer = setTimeout(() => setFlash(null), 4200);
    return () => clearTimeout(timer);
  }, [flash]);

  useEffect(() => {
    if (tab === "enroll" && students.length === 0) setShowAddForm(true);
  }, [tab, students.length]);

  async function onMark(blob) {
    setBusy(true);
    setFlash(null);
    try {
      const result = await recognizeFromBlob(blob, listStudents());
      if (!result.recognized) {
        setFlash({ tone: "bad", text: result.message });
        return;
      }
      const marked = markAttendanceRecord(result.student, result.confidence);
      if (marked.already_marked) {
        setFlash({
          tone: "warn",
          text: `${marked.attendance.full_name} is already marked today.`,
        });
      } else {
        setFlash({
          tone: "ok",
          text: `Marked ${marked.attendance.full_name} · ${result.confidence.toFixed(0)}% match`,
        });
      }
      refresh();
    } catch (err) {
      setFlash({ tone: "bad", text: err.message });
    } finally {
      setBusy(false);
    }
  }

  function onCreateStudent(e) {
    e.preventDefault();
    setBusy(true);
    setFlash(null);
    try {
      const student = createStudent(form);
      setForm({ student_code: "", full_name: "" });
      setSelectedId(student.id);
      setShowAddForm(false);
      setFlash({ tone: "ok", text: `${student.full_name} added. Capture ${TARGET_SAMPLES}+ samples next.` });
      refresh();
    } catch (err) {
      setFlash({ tone: "bad", text: err.message });
    } finally {
      setBusy(false);
    }
  }

  async function onEnroll(blob) {
    if (!selectedId) {
      setFlash({ tone: "bad", text: "Select a student before capturing samples." });
      return;
    }
    setBusy(true);
    setFlash(null);
    try {
      const descriptor = await enrollFromBlob(blob);
      const student = addDescriptor(selectedId, descriptor);
      const done = student.sample_count >= TARGET_SAMPLES;
      setFlash({
        tone: "ok",
        text: done
          ? `${student.full_name} is ready (${student.sample_count} samples).`
          : `Sample ${student.sample_count}/${TARGET_SAMPLES} saved for ${student.full_name}.`,
      });
      refresh();
    } catch (err) {
      setFlash({ tone: "bad", text: err.message });
    } finally {
      setBusy(false);
    }
  }

  function onDelete(id, name) {
    if (!window.confirm(`Remove ${name} and their face samples?`)) return;
    setBusy(true);
    try {
      deleteStudent(id);
      setFlash({ tone: "ok", text: `${name} removed.` });
      refresh();
    } catch (err) {
      setFlash({ tone: "bad", text: err.message });
    } finally {
      setBusy(false);
    }
  }

  const selectedStudent = students.find((s) => s.id === selectedId);
  const readyCount = students.filter((s) => s.sample_count > 0).length;
  const canMark = readyCount > 0;

  return (
    <div className="app-shell">
      {flash && (
        <div className={`toast ${flash.tone}`} role="status" aria-live="polite">
          <span>{flash.text}</span>
          <button type="button" className="toast-close" onClick={() => setFlash(null)} aria-label="Dismiss">
            ×
          </button>
        </div>
      )}

      <header className="topbar">
        <div className="brand">
          <div className="brand-mark">AI Face Attendance</div>
          <h1>Show up. Get recognized.</h1>
          <p>Local browser demo for enrollment, face matching, and daily check-ins.</p>
        </div>
        <div className="status-stack">
          <div className={`status-pill ${modelsLoading ? "is-loading" : "is-ready"}`}>
            <span className="status-dot" aria-hidden="true" />
            {modelsLoading ? "Loading models" : "Models ready"}
          </div>
          <div className="status-pill quiet">
            <strong>{stats?.students ?? 0}</strong> students · <strong>{stats?.samples ?? 0}</strong> samples
          </div>
        </div>
      </header>

      <nav className="tabs" aria-label="Main sections">
        {TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            className={`tab ${tab === item.id ? "active" : ""}`}
            onClick={() => setTab(item.id)}
          >
            {item.label}
          </button>
        ))}
      </nav>

      {tab === "mark" && (
        <section className="panel" key="mark">
          <div className="stage">
            {!canMark ? (
              <div className="gate-card">
                <div className="gate-icon" aria-hidden="true">
                  +
                </div>
                <h2>Enroll someone first</h2>
                <p>You need at least one student with face samples before marking attendance.</p>
                <button className="btn primary" type="button" onClick={() => setTab("enroll")}>
                  Go to Enroll
                </button>
              </div>
            ) : (
              <WebcamCapture
                onFrame={onMark}
                actionLabel={busy ? "Checking…" : "Mark attendance"}
                disabled={busy || modelsLoading}
                busy={busy}
                helperText="Keep your face inside the oval, then mark once."
              />
            )}
          </div>
          <aside className="side">
            <div className="side-header">
              <h2>Today</h2>
              <p className="hint">{records.length} check-in{records.length === 1 ? "" : "s"} so far</p>
            </div>
            <div className="list">
              {records.length === 0 ? (
                <div className="empty">
                  <div className="empty-glyph" aria-hidden="true" />
                  <strong>No check-ins yet</strong>
                  <span>Capture a face to mark the first attendance.</span>
                </div>
              ) : (
                records.map((r) => (
                  <div className="list-item" key={r.id}>
                    <div className="person">
                      <div className="avatar" aria-hidden="true">
                        {initials(r.full_name)}
                      </div>
                      <div className="list-copy">
                        <h3>{r.full_name}</h3>
                        <p>
                          {r.student_code} ·{" "}
                          {new Date(r.marked_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })} ·{" "}
                          {r.confidence}%
                        </p>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </aside>
        </section>
      )}

      {tab === "enroll" && (
        <section className="panel" key="enroll">
          <div className="stage">
            <WebcamCapture
              onFrame={onEnroll}
              actionLabel={busy ? "Saving…" : "Capture sample"}
              disabled={busy || modelsLoading || !selectedId}
              busy={busy}
              helperText={
                selectedStudent
                  ? `${selectedStudent.full_name} · sample ${selectedStudent.sample_count}/${TARGET_SAMPLES}`
                  : "Select a student on the right, then capture samples."
              }
            />
            {selectedStudent && (
              <div className="progress-card">
                <div className="progress-label">
                  <span>{selectedStudent.full_name}</span>
                  <strong>
                    {selectedStudent.sample_count}/{TARGET_SAMPLES}
                  </strong>
                </div>
                <div className="progress-track" aria-hidden="true">
                  <div
                    className="progress-fill"
                    style={{
                      width: `${Math.min(100, (selectedStudent.sample_count / TARGET_SAMPLES) * 100)}%`,
                    }}
                  />
                </div>
              </div>
            )}
          </div>
          <aside className="side">
            <div className="side-header row">
              <div>
                <h2>Roster</h2>
                <p className="hint">Select a person, then capture {TARGET_SAMPLES}+ samples.</p>
              </div>
              <button
                className="btn ghost compact"
                type="button"
                onClick={() => setShowAddForm((v) => !v)}
              >
                {showAddForm ? "Close" : "Add"}
              </button>
            </div>

            {showAddForm && (
              <form className="form-grid soft" onSubmit={onCreateStudent}>
                <label>
                  Student code
                  <input
                    value={form.student_code}
                    onChange={(e) => setForm((f) => ({ ...f, student_code: e.target.value }))}
                    placeholder="STCS001"
                    required
                    autoFocus
                  />
                </label>
                <label>
                  Full name
                  <input
                    value={form.full_name}
                    onChange={(e) => setForm((f) => ({ ...f, full_name: e.target.value }))}
                    placeholder="Alex Rivera"
                    required
                  />
                </label>
                <button className="btn primary" type="submit" disabled={busy}>
                  Save student
                </button>
              </form>
            )}

            <div className="list">
              {students.length === 0 ? (
                <div className="empty">
                  <div className="empty-glyph" aria-hidden="true" />
                  <strong>No students yet</strong>
                  <span>Tap Add to create the first person on the roster.</span>
                </div>
              ) : (
                students.map((s) => {
                  const ready = s.sample_count >= TARGET_SAMPLES;
                  return (
                    <div className={`list-item ${selectedId === s.id ? "selected" : ""}`} key={s.id}>
                      <button type="button" className="list-main" onClick={() => setSelectedId(s.id)}>
                        <div className="avatar" aria-hidden="true">
                          {initials(s.full_name)}
                        </div>
                        <div className="list-copy">
                          <h3>
                            {s.full_name}
                            {ready ? <span className="ready-tag">Ready</span> : null}
                          </h3>
                          <p>
                            {s.student_code} · {s.sample_count} sample{s.sample_count === 1 ? "" : "s"}
                          </p>
                        </div>
                      </button>
                      <button
                        className="btn danger"
                        type="button"
                        onClick={() => onDelete(s.id, s.full_name)}
                        disabled={busy}
                      >
                        Delete
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </aside>
        </section>
      )}

      {tab === "records" && (
        <section className="panel single" key="records">
          <div className="side">
            <div className="side-header row">
              <div>
                <h2>Today&apos;s attendance</h2>
                <p className="hint">Stored in localStorage on this device only.</p>
              </div>
              <button className="btn ghost compact" type="button" onClick={refresh} disabled={busy}>
                Refresh
              </button>
            </div>
            <div className="list tall">
              {records.length === 0 ? (
                <div className="empty">
                  <div className="empty-glyph" aria-hidden="true" />
                  <strong>No records today</strong>
                  <span>Marked check-ins will appear here.</span>
                </div>
              ) : (
                records.map((r) => (
                  <div className="list-item" key={r.id}>
                    <div className="person">
                      <div className="avatar" aria-hidden="true">
                        {initials(r.full_name)}
                      </div>
                      <div className="list-copy">
                        <h3>{r.full_name}</h3>
                        <p>
                          {r.student_code} · {new Date(r.marked_at).toLocaleString()} · {r.confidence}%
                        </p>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </section>
      )}

      <footer className="site-footer">
        <span>
          Tip: enroll <strong>3+</strong> samples per person for steadier matches.
        </span>
        <span>Local-only demo · data stays in this browser</span>
      </footer>
    </div>
  );
}
