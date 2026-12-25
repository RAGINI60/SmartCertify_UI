// Shapes of the exam API (api/exams). The backend DTOs should match these field names.

export type ExamStatus = 'In Progress' | 'Completed';

export interface ExamChoice {
  choiceId: number;
  choiceText: string;
  isCode: boolean;
}

/** A question while the exam is being taken: never contains the correct answer. */
export interface ExamQuestion {
  examQuestionId: number;
  questionText: string;
  isCode: boolean;
  difficultyLevel: string;
  choices: ExamChoice[];
  selectedChoiceId: number | null;
  reviewLater: boolean;
}

/** GET api/exams/{id} and POST api/exams */
export interface ExamSession {
  examId: number;
  courseId: number;
  courseTitle: string;
  status: ExamStatus;
  totalQuestions: number;
  remainingSeconds: number;      // the server owns the timer; the page counts down from this
  questions: ExamQuestion[];
}

/** One row of GET api/exams (history) */
export interface ExamSummary {
  examId: number;
  courseId: number;
  courseTitle: string;
  status: ExamStatus;
  startedOn: string;             // ISO date in UTC ("...Z")
  finishedOn: string | null;
  totalQuestions: number;
  correctAnswers: number;
  scorePercent: number;
  passed: boolean;
}

export interface ReviewChoice extends ExamChoice {
  isCorrect: boolean;
}

export interface ExamReviewItem {
  questionText: string;
  isCode: boolean;
  selectedChoiceId: number | null;
  isCorrect: boolean;
  explanation?: string | null;   // optional: show why the answer is correct
  choices: ReviewChoice[];
}

/** POST api/exams/{id}/submit and GET api/exams/{id}/result */
export interface ExamResult extends ExamSummary {
  passPercent: number;
  questions: ExamReviewItem[];
}
