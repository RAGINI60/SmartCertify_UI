import { Component, DestroyRef, HostListener, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { interval } from 'rxjs';
import { ExamService, examErrorMessage } from '../../services/ExamService';
import { ExamQuestion, ExamSession } from '../../models/exam';

/**
 * /exam/start/:courseId → starts (or resumes) a test, then switches the URL to /exam/:examId
 * /exam/:examId         → the test itself: timer, question navigator, answers saved on every click
 */
@Component({
  selector: 'app-exam-take',
  imports: [RouterLink],
  templateUrl: './exam-take.html',
  styleUrl: './exam-take.css',
})
export class ExamTake implements OnInit {
  private exams = inject(ExamService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private destroyRef = inject(DestroyRef);

  readonly isMock = this.exams.isMock;
  readonly letters = 'ABCDEFGH';

  session = signal<ExamSession | null>(null);
  index = signal(0);
  remaining = signal(0);
  isLoading = signal(true);
  isSubmitting = signal(false);
  showSubmitDialog = signal(false);
  errorMessage = signal('');
  saveError = signal('');
  savingId = signal<number | null>(null);        // which question is being saved right now

  current = computed<ExamQuestion | null>(() => this.session()?.questions[this.index()] ?? null);
  total = computed(() => this.session()?.totalQuestions ?? 0);
  answeredCount = computed(() => this.session()?.questions.filter(q => q.selectedChoiceId != null).length ?? 0);
  flaggedCount = computed(() => this.session()?.questions.filter(q => q.reviewLater).length ?? 0);
  unansweredCount = computed(() => this.total() - this.answeredCount());
  progressPercent = computed(() => (this.total() ? (100 * this.answeredCount()) / this.total() : 0));
  isLast = computed(() => this.index() === this.total() - 1);
  timeText = computed(() => {
    const s = this.remaining();
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  });
  timeLevel = computed<'ok' | 'low' | 'critical'>(() =>
    this.remaining() <= 30 ? 'critical' : this.remaining() <= 120 ? 'low' : 'ok');

  ngOnInit(): void {
    const courseId = Number(this.route.snapshot.paramMap.get('courseId'));
    const examId = Number(this.route.snapshot.paramMap.get('examId'));

    if (courseId) {
      this.exams.start(courseId).subscribe({
        next: s => this.router.navigate(['/exam', s.examId], { replaceUrl: true }),
        error: err => this.fail(err, 'Could not start the test.'),
      });
    } else {
      this.exams.get(examId).subscribe({
        next: s => this.open(s),
        error: err => this.fail(err, 'Could not load the test.'),
      });
    }
  }

  private open(s: ExamSession) {
    if (s.status === 'Completed') {                       // already submitted, or time ran out while away
      this.goToResult(s.examId);
      return;
    }
    this.session.set(s);
    this.remaining.set(s.remainingSeconds);
    const firstOpen = s.questions.findIndex(q => q.selectedChoiceId == null);
    this.index.set(firstOpen >= 0 ? firstOpen : 0);       // resume at the first unanswered question
    this.isLoading.set(false);

    interval(1000).pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      if (this.isSubmitting()) return;
      const left = Math.max(0, this.remaining() - 1);
      this.remaining.set(left);
      if (left === 0) this.submit(true);                  // time's up → submit automatically
    });
  }

  // ───────── answering ─────────

  choose(choiceId: number) {
    const q = this.current();
    if (!q || this.isSubmitting() || q.selectedChoiceId === choiceId) return;
    this.updateQuestion(q.examQuestionId, { selectedChoiceId: choiceId });
    this.save(q.examQuestionId);
  }

  clearAnswer() {
    const q = this.current();
    if (!q || q.selectedChoiceId == null) return;
    this.updateQuestion(q.examQuestionId, { selectedChoiceId: null });
    this.save(q.examQuestionId);
  }

  toggleReview() {
    const q = this.current();
    if (!q) return;
    this.updateQuestion(q.examQuestionId, { reviewLater: !q.reviewLater });
    this.save(q.examQuestionId);
  }

  // ───────── navigation ─────────

  goTo(i: number) { this.index.set(i); }
  prev() { this.index.update(i => Math.max(0, i - 1)); }
  next() { this.index.update(i => Math.min(this.total() - 1, i + 1)); }

  /** Keyboard: ←/→ move between questions, A–D (or 1–4) pick a choice. */
  @HostListener('document:keydown', ['$event'])
  onKey(e: KeyboardEvent) {
    if (!this.session() || this.showSubmitDialog() || e.ctrlKey || e.metaKey || e.altKey) return;
    const tag = (e.target as HTMLElement)?.tagName;
    if (tag === 'TEXTAREA' || (tag === 'INPUT' && (e.target as HTMLInputElement).type !== 'radio')) return;

    if (e.key === 'ArrowRight') { this.next(); e.preventDefault(); return; }
    if (e.key === 'ArrowLeft') { this.prev(); e.preventDefault(); return; }
    const q = this.current();
    if (!q) return;
    const byLetter = this.letters.indexOf(e.key.toUpperCase());
    const i = byLetter >= 0 ? byLetter : Number(e.key) - 1;
    if (i >= 0 && i < q.choices.length) this.choose(q.choices[i].choiceId);
  }

  // ───────── submitting ─────────

  askSubmit() { this.showSubmitDialog.set(true); }
  cancelSubmit() { this.showSubmitDialog.set(false); }

  submit(auto = false) {
    const s = this.session();
    if (!s || this.isSubmitting()) return;
    this.showSubmitDialog.set(false);
    this.isSubmitting.set(true);
    this.exams.submit(s.examId).subscribe({
      next: () => this.goToResult(s.examId, auto),
      error: err => {
        this.isSubmitting.set(false);
        this.saveError.set(examErrorMessage(err, 'Could not submit. Please try again.'));
      },
    });
  }

  // ───────── helpers ─────────

  /** Saves right away, so a refresh or a closed tab never loses an answer. */
  private save(examQuestionId: number) {
    const s = this.session()!;
    const q = s.questions.find(x => x.examQuestionId === examQuestionId)!;
    this.saveError.set('');
    this.savingId.set(examQuestionId);
    this.exams.saveAnswer(s.examId, examQuestionId, q.selectedChoiceId, q.reviewLater).subscribe({
      next: () => this.savingId.set(null),
      error: err => {
        this.savingId.set(null);
        const msg = examErrorMessage(err, '');
        if (msg.startsWith('Time is up') || msg.includes('already been submitted')) {
          this.goToResult(s.examId, true);
        } else {
          this.saveError.set('Your last answer was not saved. Check your connection and select it again.');
        }
      },
    });
  }

  private updateQuestion(id: number, change: Partial<ExamQuestion>) {
    this.session.update(s => s && {
      ...s,
      questions: s.questions.map(q => (q.examQuestionId === id ? { ...q, ...change } : q)),
    });
  }

  private goToResult(examId: number, timeUp = false) {
    this.router.navigate(['/exam', examId, 'result'], { replaceUrl: true, queryParams: timeUp ? { timeUp: 1 } : {} });
  }

  private fail(err: any, fallback: string) {
    this.isLoading.set(false);
    this.errorMessage.set(examErrorMessage(err, fallback));
  }
}
