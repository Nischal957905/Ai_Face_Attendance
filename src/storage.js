const STUDENTS_KEY = "afa_students_v1";
const ATTENDANCE_KEY = "afa_attendance_v1";

function read(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function write(key, value) {
  localStorage.setItem(key, JSON.stringify(value));
}

export function listStudents() {
  return read(STUDENTS_KEY, []);
}

export function saveStudents(students) {
  write(STUDENTS_KEY, students);
}

export function createStudent({ student_code, full_name }) {
  const students = listStudents();
  const code = student_code.trim();
  if (students.some((s) => s.student_code.toLowerCase() === code.toLowerCase())) {
    throw new Error("Student code already exists.");
  }
  const student = {
    id: crypto.randomUUID(),
    student_code: code,
    full_name: full_name.trim(),
    descriptors: [],
    created_at: new Date().toISOString(),
  };
  students.push(student);
  saveStudents(students);
  return student;
}

export function deleteStudent(id) {
  saveStudents(listStudents().filter((s) => s.id !== id));
  write(
    ATTENDANCE_KEY,
    listAttendanceAll().filter((r) => r.student_id !== id)
  );
}

export function addDescriptor(studentId, descriptor) {
  const students = listStudents();
  const student = students.find((s) => s.id === studentId);
  if (!student) throw new Error("Student not found.");
  student.descriptors.push(Array.from(descriptor));
  saveStudents(students);
  return {
    ...student,
    sample_count: student.descriptors.length,
  };
}

export function listAttendanceAll() {
  return read(ATTENDANCE_KEY, []);
}

export function listAttendanceToday() {
  const today = new Date().toDateString();
  return listAttendanceAll()
    .filter((r) => new Date(r.marked_at).toDateString() === today)
    .sort((a, b) => new Date(b.marked_at) - new Date(a.marked_at));
}

export function markAttendanceRecord(student, confidence) {
  const all = listAttendanceAll();
  const today = new Date().toDateString();
  const existing = all.find(
    (r) => r.student_id === student.id && new Date(r.marked_at).toDateString() === today
  );
  if (existing) {
    return { already_marked: true, attendance: existing };
  }
  const attendance = {
    id: crypto.randomUUID(),
    student_id: student.id,
    student_code: student.student_code,
    full_name: student.full_name,
    marked_at: new Date().toISOString(),
    confidence: Number(confidence).toFixed(1),
    source: "webcam-local",
  };
  all.push(attendance);
  write(ATTENDANCE_KEY, all);
  return { already_marked: false, attendance };
}

export function getStats() {
  const students = listStudents();
  const samples = students.reduce((n, s) => n + (s.descriptors?.length || 0), 0);
  return {
    students: students.length,
    samples,
    model_ready: samples > 0,
  };
}
