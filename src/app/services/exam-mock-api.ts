import { HttpErrorResponse } from '@angular/common/http';
import { Observable, defer, delay, of, throwError } from 'rxjs';
import { ExamResult, ExamSession, ExamSummary } from '../models/exam';

/**
 * A FAKE exam backend that runs in the browser, so the exam pages can be built and tried before the
 * real API exists. It behaves like the planned api/exams endpoints (same JSON shapes, same rules:
 * resume, timer, scoring, 400/404 errors) and keeps its data in localStorage.
 *
 * Switch it off with `mockExams: false` in src/environments/environment.development.ts.
 */

// Same knobs the backend's ExamOptions will have
const QUESTIONS_PER_EXAM = 8;
const SECONDS_PER_QUESTION = 90;
const GRACE_SECONDS = 30;
const PASS_PERCENT = 70;
const LATENCY_MS = 300;                   // feels like a network call, so loading states are visible
const STORAGE_KEY = 'mockExams';

interface BankQuestion {
  text: string;
  isCode?: boolean;
  difficulty: 'Easy' | 'Medium' | 'Hard';
  choices: { text: string; correct?: boolean; isCode?: boolean }[];
  explanation: string;
}

// A small sample question bank; every course gets a random selection from it
const BANK: BankQuestion[] = [
  { text: 'Which HTTP status code means "Not Found"?', difficulty: 'Easy',
    choices: [{ text: '200' }, { text: '301' }, { text: '404', correct: true }, { text: '500' }],
    explanation: '404 means the server could not find the requested resource.' },
  { text: 'What does SQL stand for?', difficulty: 'Easy',
    choices: [{ text: 'Structured Query Language', correct: true }, { text: 'Simple Query Logic' }, { text: 'Sequential Query List' }, { text: 'Standard Question Language' }],
    explanation: 'SQL = Structured Query Language, used to query relational databases.' },
  { text: 'What is printed?\n\nconst a = [1, 2, 3];\nconsole.log(a.map(x => x * 2).join("-"));', isCode: true, difficulty: 'Medium',
    choices: [{ text: '1-2-3' }, { text: '2-4-6', correct: true }, { text: '[2,4,6]' }, { text: '246' }],
    explanation: 'map doubles each value → [2,4,6]; join("-") makes "2-4-6".' },
  { text: 'Which Angular feature runs code before a route is activated?', difficulty: 'Medium',
    choices: [{ text: 'Pipe' }, { text: 'Interceptor' }, { text: 'Route guard (canActivate)', correct: true }, { text: 'Directive' }],
    explanation: 'canActivate guards decide whether navigation to a route may continue.' },
  { text: 'Which SQL clause filters rows AFTER grouping?', difficulty: 'Medium',
    choices: [{ text: 'WHERE' }, { text: 'HAVING', correct: true }, { text: 'ORDER BY' }, { text: 'LIMIT' }],
    explanation: 'WHERE filters rows before GROUP BY; HAVING filters the groups after it.' },
  { text: 'In Java, which keyword prevents a class from being subclassed?', difficulty: 'Easy',
    choices: [{ text: 'static' }, { text: 'final', correct: true }, { text: 'private' }, { text: 'sealed' }],
    explanation: 'A final class cannot be extended.' },
  { text: 'What does this React hook call do?\n\nuseEffect(() => { load(); }, []);', isCode: true, difficulty: 'Medium',
    choices: [{ text: 'Runs load() on every render' }, { text: 'Runs load() once after the first render', correct: true }, { text: 'Never runs load()' }, { text: 'Runs load() before rendering' }],
    explanation: 'An empty dependency array means the effect runs only once, after mounting.' },
  { text: 'Which data structure works on a First-In-First-Out basis?', difficulty: 'Easy',
    choices: [{ text: 'Stack' }, { text: 'Queue', correct: true }, { text: 'Tree' }, { text: 'Graph' }],
    explanation: 'A queue removes items in the order they were added (FIFO).' },
  { text: 'What is the time complexity of binary search on a sorted array?', difficulty: 'Hard',
    choices: [{ text: 'O(n)' }, { text: 'O(n log n)' }, { text: 'O(log n)', correct: true }, { text: 'O(1)' }],
    explanation: 'Each step halves the search range, so it takes about log₂(n) steps.' },
  { text: 'Which C# keyword makes a method run asynchronously with await?', difficulty: 'Easy',
    choices: [{ text: 'async', correct: true }, { text: 'yield' }, { text: 'volatile' }, { text: 'lock' }],
    explanation: 'An async method can use await to wait for tasks without blocking the thread.' },
  { text: 'What does this return?\n\nSELECT COUNT(*) FROM Users WHERE 1 = 0;', isCode: true, difficulty: 'Hard',
    choices: [{ text: 'NULL' }, { text: '0', correct: true }, { text: 'An error' }, { text: 'The number of users' }],
    explanation: '1 = 0 is never true, so no rows match; COUNT(*) of no rows is 0, not NULL.' },
  { text: 'Which HTTP method should be used to partially update a resource?', difficulty: 'Medium',
    choices: [{ text: 'GET' }, { text: 'PUT' }, { text: 'PATCH', correct: true }, { text: 'POST' }],
    explanation: 'PATCH applies a partial update; PUT replaces the whole resource.' },
];

interface MockExamQuestion {
  examQuestionId: number;
  bankIndex: number;
  selectedChoiceId: number | null;
  reviewLater: boolean;
  isCorrect: boolean | null;
}

interface MockExam {
  examId: number;
  userKey: string;
  courseId: number;
  courseTitle: string;
  status: 'In Progress' | 'Completed';
  startedOn: number;         // ms
  finishedOn: number | null;
  questions: MockExamQuestion[];
}

// Stable choice ids: question 3's choices are 301, 302, ...
const choiceId = (bankIndex: number, i: number) => (bankIndex + 1) * 100 + i + 1;

export class ExamMockApi {
  /** userKey keeps each logged-in user's exams separate (like the real API does with the JWT). */
  constructor(private userKey: () => string) {}

  start(courseId: number, courseTitle: string): Observable<ExamSession> {
    return this.run(() => {
      const all = this.load();
      const existing = all.find(e => this.mine(e) && e.courseId === courseId && e.status === 'In Progress');
      if (existing) {
        if (!this.isExpired(existing)) return this.toSession(existing);      // resume
        this.finish(existing);
      }

      const picked = [...BANK.keys()].sort(() => Math.random() - 0.5).slice(0, QUESTIONS_PER_EXAM);
      const nextExamId = Math.max(0, ...all.map(e => e.examId)) + 1;
      const exam: MockExam = {
        examId: nextExamId,
        userKey: this.userKey(),
        courseId,
        courseTitle,
        status: 'In Progress',
        startedOn: Date.now(),
        finishedOn: null,
        questions: picked.map((bankIndex, i) => ({
          examQuestionId: nextExamId * 1000 + i + 1, bankIndex, selectedChoiceId: null, reviewLater: false, isCorrect: null,
        })),
      };
      all.push(exam);
      this.save(all);
      return this.toSession(exam);
    });
  }

  get(examId: number): Observable<ExamSession> {
    return this.run(() => {
      const all = this.load();
      const exam = this.owned(all, examId);
      if (exam.status === 'In Progress' && this.isExpired(exam)) { this.finish(exam); this.save(all); }
      return this.toSession(exam);
    });
  }

  saveAnswer(examId: number, examQuestionId: number, selectedChoiceId: number | null, reviewLater: boolean): Observable<void> {
    return this.run(() => {
      const all = this.load();
      const exam = this.owned(all, examId);
      if (exam.status !== 'In Progress') throw badRequest('This exam has already been submitted.');
      if (this.isExpired(exam)) { this.finish(exam); this.save(all); throw badRequest('Time is up. Your exam was submitted automatically.'); }

      const q = exam.questions.find(x => x.examQuestionId === examQuestionId);
      if (!q) throw notFound('That question is not part of this exam.');
      if (selectedChoiceId != null && !BANK[q.bankIndex].choices.some((_, i) => choiceId(q.bankIndex, i) === selectedChoiceId)) {
        throw badRequest('That choice does not belong to this question.');
      }
      q.selectedChoiceId = selectedChoiceId;
      q.reviewLater = reviewLater;
      this.save(all);
    });
  }

  submit(examId: number): Observable<ExamResult> {
    return this.run(() => {
      const all = this.load();
      const exam = this.owned(all, examId);
      if (exam.status === 'In Progress') { this.finish(exam); this.save(all); }
      return this.toResult(exam);
    });
  }

  result(examId: number): Observable<ExamResult> {
    return this.run(() => {
      const all = this.load();
      const exam = this.owned(all, examId);
      if (exam.status === 'In Progress' && this.isExpired(exam)) { this.finish(exam); this.save(all); }
      if (exam.status !== 'Completed') throw badRequest('Submit the exam to see your result.');
      return this.toResult(exam);
    });
  }

  history(): Observable<ExamSummary[]> {
    return this.run(() =>
      this.load().filter(e => this.mine(e)).sort((a, b) => b.startedOn - a.startedOn).map(e => this.toSummary(e)));
  }

  /** Deletes all mock exams (handy while designing). */
  reset(): void {
    localStorage.removeItem(STORAGE_KEY);
  }

  // ───────── rules (the same ones the real ExamService should have) ─────────

  private deadline(e: MockExam) { return e.startedOn + e.questions.length * SECONDS_PER_QUESTION * 1000; }
  private isExpired(e: MockExam) { return Date.now() > this.deadline(e) + GRACE_SECONDS * 1000; }

  private finish(e: MockExam) {
    for (const q of e.questions) {
      const correctIndex = BANK[q.bankIndex].choices.findIndex(c => c.correct);
      q.isCorrect = q.selectedChoiceId === choiceId(q.bankIndex, correctIndex);
    }
    e.status = 'Completed';
    e.finishedOn = Math.min(Date.now(), this.deadline(e));
  }

  private mine(e: MockExam) { return e.userKey === this.userKey(); }

  private owned(all: MockExam[], examId: number): MockExam {
    const exam = all.find(e => e.examId === examId);
    if (!exam || !this.mine(exam)) throw notFound('Exam was not found.');   // someone else's exam = not found
    return exam;
  }

  // ───────── mapping to the API shapes ─────────

  private toSession(e: MockExam): ExamSession {
    return {
      examId: e.examId,
      courseId: e.courseId,
      courseTitle: e.courseTitle,
      status: e.status,
      totalQuestions: e.questions.length,
      remainingSeconds: e.status === 'In Progress' ? Math.max(0, Math.floor((this.deadline(e) - Date.now()) / 1000)) : 0,
      questions: e.questions.map(q => {
        const b = BANK[q.bankIndex];
        return {
          examQuestionId: q.examQuestionId,
          questionText: b.text,
          isCode: !!b.isCode,
          difficultyLevel: b.difficulty,
          selectedChoiceId: q.selectedChoiceId,
          reviewLater: q.reviewLater,
          choices: b.choices.map((c, i) => ({ choiceId: choiceId(q.bankIndex, i), choiceText: c.text, isCode: !!c.isCode })),
        };
      }),
    };
  }

  private toSummary(e: MockExam): ExamSummary {
    const total = e.questions.length;
    const correct = e.questions.filter(q => q.isCorrect).length;
    const scorePercent = total ? Math.round((100 * correct) / total) : 0;
    return {
      examId: e.examId,
      courseId: e.courseId,
      courseTitle: e.courseTitle,
      status: e.status,
      startedOn: new Date(e.startedOn).toISOString(),
      finishedOn: e.finishedOn ? new Date(e.finishedOn).toISOString() : null,
      totalQuestions: total,
      correctAnswers: correct,
      scorePercent,
      passed: e.status === 'Completed' && scorePercent >= PASS_PERCENT,
    };
  }

  private toResult(e: MockExam): ExamResult {
    return {
      ...this.toSummary(e),
      passPercent: PASS_PERCENT,
      questions: e.questions.map(q => {
        const b = BANK[q.bankIndex];
        return {
          questionText: b.text,
          isCode: !!b.isCode,
          selectedChoiceId: q.selectedChoiceId,
          isCorrect: !!q.isCorrect,
          explanation: b.explanation,
          choices: b.choices.map((c, i) => ({
            choiceId: choiceId(q.bankIndex, i), choiceText: c.text, isCode: !!c.isCode, isCorrect: !!c.correct,
          })),
        };
      }),
    };
  }

  // ───────── storage + fake network ─────────

  private load(): MockExam[] {
    try { return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]'); } catch { return []; }
  }

  private save(all: MockExam[]) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(all));
  }

  /** Runs fn when subscribed, after a short delay; thrown errors become observable errors (like HttpClient). */
  private run<T>(fn: () => T): Observable<T> {
    return defer(() => {
      try { return of(fn()); } catch (e) { return throwError(() => e); }
    }).pipe(delay(LATENCY_MS));
  }
}

// Errors shaped like the real API's ProblemDetails responses
function badRequest(detail: string) {
  return new HttpErrorResponse({ status: 400, statusText: 'Bad Request', error: { status: 400, title: 'Bad request', detail } });
}
function notFound(detail: string) {
  return new HttpErrorResponse({ status: 404, statusText: 'Not Found', error: { status: 404, title: 'Not found', detail } });
}
