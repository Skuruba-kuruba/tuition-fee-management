const express = require('express');
const cors = require('cors');
const path = require('path');
const app = express();
const PORT = process.env.PORT || 4000;

app.use(cors());
app.use(express.json());
app.use(express.static(__dirname));

// ─── In-memory store ───────────────────────────────────────────────────────
let students = [];
let studentCounter = 1;

function generateStudentId() {
  return 'STU' + String(studentCounter++).padStart(4, '0');
}

function now() { return new Date().toISOString(); }

function recomputeStatus(s) {
  if (s.pendingBalance <= 0) return 'paid';
  if (s.dueDate && new Date(s.dueDate) < new Date()) return 'overdue';
  return 'pending';
}

function toPublicStudent(s) {
  return {
    studentId: s.studentId,
    name: s.name,
    contact: s.contact,
    course: s.course,
    totalFee: s.totalFee,
    amountPaid: s.amountPaid,
    pendingBalance: s.pendingBalance,
    status: s.status,
    dueDate: s.dueDate || null,
    createdAt: s.createdAt,
    paymentHistory: s.paymentHistory,
  };
}

// ─── Seed sample data ──────────────────────────────────────────────────────
function seed() {
  const samples = [
    { name: 'Ananya Rao',     contact: '9876543210', course: 'Class 10 - Mathematics', totalFee: 15000, paid: 15000 },
    { name: 'Rahul Mehta',    contact: '9876501234', course: 'Class 12 - Physics',      totalFee: 18000, paid: 9000 },
    { name: 'Sneha Kulkarni', contact: '9123456780', course: 'Class 9 - Science',       totalFee: 12000, paid: 4000 },
  ];
  samples.forEach(s => {
    const id = generateStudentId();
    const student = {
      studentId: id,
      name: s.name,
      contact: s.contact,
      course: s.course,
      totalFee: s.totalFee,
      amountPaid: s.paid,
      pendingBalance: s.totalFee - s.paid,
      dueDate: null,
      createdAt: now(),
      paymentHistory: s.paid > 0 ? [{ amount: s.paid, date: now(), note: 'Initial payment' }] : [],
    };
    student.status = recomputeStatus(student);
    students.push(student);
  });
}
seed();

// ─── Routes ────────────────────────────────────────────────────────────────

app.get('/health', (req, res) => {
  res.json({ status: 'ok', service: 'Tuition Fee Management API', timestamp: now() });
});

// ── Students ─────────────────────────────────────────────────────────────
// POST /api/students — create new student (auto-generates ID)
app.post('/api/students', (req, res) => {
  const { name, contact, course, totalFee, dueDate } = req.body;
  if (!name || !contact || !course || totalFee === undefined) {
    return res.status(400).json({ error: 'INVALID_BODY', message: 'name, contact, course, and totalFee are required.' });
  }
  const fee = parseFloat(totalFee);
  if (isNaN(fee) || fee < 0) {
    return res.status(400).json({ error: 'INVALID_FEE', message: 'totalFee must be a valid non-negative number.' });
  }

  const student = {
    studentId: generateStudentId(),
    name: name.trim(),
    contact: contact.trim(),
    course: course.trim(),
    totalFee: fee,
    amountPaid: 0,
    pendingBalance: fee,
    dueDate: dueDate || null,
    createdAt: now(),
    paymentHistory: [],
  };
  student.status = recomputeStatus(student);
  students.push(student);
  res.status(201).json(toPublicStudent(student));
});

// GET /api/students — list all, supports ?search=
app.get('/api/students', (req, res) => {
  const { search, status } = req.query;
  let list = students;
  if (search) {
    const q = search.toLowerCase();
    list = list.filter(s => s.name.toLowerCase().includes(q) || s.studentId.toLowerCase().includes(q));
  }
  if (status) list = list.filter(s => s.status === status);
  res.json({ count: list.length, students: list.map(toPublicStudent) });
});

// GET /api/students/:id
app.get('/api/students/:id', (req, res) => {
  const student = students.find(s => s.studentId === req.params.id);
  if (!student) return res.status(404).json({ error: 'NOT_FOUND', message: 'Student not found.' });
  res.json(toPublicStudent(student));
});

// PUT /api/students/:id — edit details
app.put('/api/students/:id', (req, res) => {
  const student = students.find(s => s.studentId === req.params.id);
  if (!student) return res.status(404).json({ error: 'NOT_FOUND', message: 'Student not found.' });

  const { name, contact, course, totalFee, dueDate } = req.body;
  if (name !== undefined) student.name = name.trim();
  if (contact !== undefined) student.contact = contact.trim();
  if (course !== undefined) student.course = course.trim();
  if (dueDate !== undefined) student.dueDate = dueDate;
  if (totalFee !== undefined) {
    const fee = parseFloat(totalFee);
    if (isNaN(fee) || fee < 0) {
      return res.status(400).json({ error: 'INVALID_FEE', message: 'totalFee must be a valid non-negative number.' });
    }
    student.totalFee = fee;
    student.pendingBalance = fee - student.amountPaid;
  }
  student.status = recomputeStatus(student);
  res.json(toPublicStudent(student));
});

// DELETE /api/students/:id
app.delete('/api/students/:id', (req, res) => {
  const idx = students.findIndex(s => s.studentId === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'NOT_FOUND', message: 'Student not found.' });
  students.splice(idx, 1);
  res.json({ message: `Student ${req.params.id} deleted.` });
});

// ── Payments ─────────────────────────────────────────────────────────────
// POST /api/students/:id/payments — record a new payment
app.post('/api/students/:id/payments', (req, res) => {
  const student = students.find(s => s.studentId === req.params.id);
  if (!student) return res.status(404).json({ error: 'NOT_FOUND', message: 'Student not found.' });

  const { amount, note } = req.body;
  const amt = parseFloat(amount);
  if (isNaN(amt) || amt <= 0) {
    return res.status(400).json({ error: 'INVALID_AMOUNT', message: 'amount must be a positive number.' });
  }
  if (amt > student.pendingBalance) {
    return res.status(422).json({
      error: 'OVERPAYMENT',
      message: `Payment of ₹${amt} exceeds pending balance of ₹${student.pendingBalance}.`,
      pendingBalance: student.pendingBalance,
    });
  }

  const payment = { amount: amt, date: now(), note: note || '' };
  student.paymentHistory.push(payment);
  student.amountPaid += amt;
  student.pendingBalance -= amt;
  student.status = recomputeStatus(student);

  res.status(201).json({
    message: `Payment of ₹${amt} recorded for ${student.name}.`,
    payment,
    student: toPublicStudent(student),
  });
});

// GET /api/students/:id/payments — payment history
app.get('/api/students/:id/payments', (req, res) => {
  const student = students.find(s => s.studentId === req.params.id);
  if (!student) return res.status(404).json({ error: 'NOT_FOUND', message: 'Student not found.' });
  res.json({ studentId: student.studentId, name: student.name, count: student.paymentHistory.length, payments: student.paymentHistory });
});

// ── Dashboard ─────────────────────────────────────────────────────────────
app.get('/api/dashboard', (req, res) => {
  const totalStudents = students.length;
  const totalCollected = students.reduce((s, st) => s + st.amountPaid, 0);
  const totalPending = students.reduce((s, st) => s + st.pendingBalance, 0);
  const totalExpected = students.reduce((s, st) => s + st.totalFee, 0);
  const paidCount = students.filter(s => s.status === 'paid').length;
  const pendingCount = students.filter(s => s.status === 'pending').length;
  const overdueCount = students.filter(s => s.status === 'overdue').length;

  res.json({
    totalStudents,
    totalExpected,
    totalCollected,
    totalPending,
    collectionRate: totalExpected > 0 ? Math.round((totalCollected / totalExpected) * 100) : 0,
    statusBreakdown: { paid: paidCount, pending: pendingCount, overdue: overdueCount },
  });
});

// Home
app.get('/', (req, res) => res.sendFile(path.join(__dirname, 'index.html')));

app.listen(PORT, () => {
  console.log(`\n📒  Tuition Fee Management API → http://localhost:${PORT}`);
  console.log(`   GET  /api/students`);
  console.log(`   POST /api/students`);
  console.log(`   POST /api/students/:id/payments`);
  console.log(`   GET  /api/dashboard\n`);
});
