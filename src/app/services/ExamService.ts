import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, map, of, switchMap } from 'rxjs';
import { environment } from '../../environments/environment';
import { ExamResult, ExamSession, ExamSummary } from '../models/exam';
import { AuthService } from './AuthService';
import { CoursesService } from './CoursesService';
import { ExamMockApi } from './exam-mock-api';

/**
 * Talks to api/exams. While the backend isn't built, `environment.mockExams = true` makes it use
 * ExamMockApi (fake data in localStorage) instead — the pages don't know the difference.
 *
 * Planned endpoints:
 *   POST api/exams                                {courseId}  → ExamSession (starts or resumes)
 *   GET  api/exams                                            → ExamSummary[]
 *   GET  api/exams/{id}                                       → ExamSession
 *   PUT  api/exams/{id}/questions/{examQuestionId} {selectedChoiceId, reviewLater} → 204
 *   POST api/exams/{id}/submit                                → ExamResult
 *   GET  api/exams/{id}/result                                → ExamResult
 */
@Injectable({ providedIn: 'root' })
export class ExamService {
  private http = inject(HttpClient);
  private courses = inject(CoursesService);
  private auth = inject(AuthService);
  private apiUrl = `${environment.apiUrl}/exams`;

  readonly isMock = environment.mockExams;
  private mock = new ExamMockApi(() => this.auth.session()?.userId ?? 'anonymous');

  start(courseId: number): Observable<ExamSession> {
    if (this.isMock) {
      // The mock only needs the course title; the course list itself comes from the real API
      return this.courses.getCourses().pipe(
        map(list => list.find(c => c.courseId === courseId)?.title ?? `Course ${courseId}`),
        catchError(() => of(`Course ${courseId}`)),
        switchMap(title => this.mock.start(courseId, title)),
      );
    }
    return this.http.post<ExamSession>(this.apiUrl, { courseId });
  }

  get(examId: number): Observable<ExamSession> {
    return this.isMock ? this.mock.get(examId) : this.http.get<ExamSession>(`${this.apiUrl}/${examId}`);
  }

  saveAnswer(examId: number, examQuestionId: number, selectedChoiceId: number | null, reviewLater: boolean): Observable<void> {
    return this.isMock
      ? this.mock.saveAnswer(examId, examQuestionId, selectedChoiceId, reviewLater)
      : this.http.put<void>(`${this.apiUrl}/${examId}/questions/${examQuestionId}`, { selectedChoiceId, reviewLater });
  }

  submit(examId: number): Observable<ExamResult> {
    return this.isMock ? this.mock.submit(examId) : this.http.post<ExamResult>(`${this.apiUrl}/${examId}/submit`, {});
  }

  result(examId: number): Observable<ExamResult> {
    return this.isMock ? this.mock.result(examId) : this.http.get<ExamResult>(`${this.apiUrl}/${examId}/result`);
  }

  history(): Observable<ExamSummary[]> {
    return this.isMock ? this.mock.history() : this.http.get<ExamSummary[]>(this.apiUrl);
  }

  /** Mock only: wipe the fake exams. */
  resetMock(): void {
    this.mock.reset();
  }
}

/** Reads the message from an API error: ProblemDetails { detail }, { message } or plain text. */
export function examErrorMessage(err: any, fallback: string): string {
  const e = err?.error;
  if (typeof e === 'string' && e) return e;
  return e?.detail || e?.message || fallback;
}
