import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ExamService, examErrorMessage } from '../../services/ExamService';
import { ExamResult } from '../../models/exam';

type ReviewFilter = 'all' | 'wrong' | 'correct';

/** /exam/:examId/result — score, pass/fail, and a review of every question with the correct answer. */
@Component({
  selector: 'app-exam-result',
  imports: [RouterLink, DatePipe],
  templateUrl: './exam-result.html',
  styleUrl: './exam-result.css',
})
export class ExamResultPage implements OnInit {
  private exams = inject(ExamService);
  private route = inject(ActivatedRoute);

  readonly letters = 'ABCDEFGH';
  readonly timeUp = this.route.snapshot.queryParamMap.has('timeUp');   // set when the timer submitted it

  result = signal<ExamResult | null>(null);
  errorMessage = signal('');
  filter = signal<ReviewFilter>('all');

  wrongCount = computed(() => this.result()?.questions.filter(q => !q.isCorrect).length ?? 0);
  unansweredCount = computed(() => this.result()?.questions.filter(q => q.selectedChoiceId == null).length ?? 0);

  /** Questions to show, keeping their original number. */
  visibleQuestions = computed(() => {
    const qs = (this.result()?.questions ?? []).map((q, i) => ({ q, number: i + 1 }));
    switch (this.filter()) {
      case 'wrong': return qs.filter(x => !x.q.isCorrect);
      case 'correct': return qs.filter(x => x.q.isCorrect);
      default: return qs;
    }
  });

  /** For the score ring: circumference of r=52 is ~326.7 */
  readonly ringLength = 2 * Math.PI * 52;
  ringOffset = computed(() => this.ringLength * (1 - (this.result()?.scorePercent ?? 0) / 100));

  ngOnInit(): void {
    const examId = Number(this.route.snapshot.paramMap.get('examId'));
    this.exams.result(examId).subscribe({
      next: r => this.result.set(r),
      error: err => this.errorMessage.set(examErrorMessage(err, 'Could not load the result.')),
    });
  }

  timeTaken(r: ExamResult): string {
    if (!r.finishedOn) return '–';
    const secs = Math.max(0, Math.round((+new Date(r.finishedOn) - +new Date(r.startedOn)) / 1000));
    const m = Math.floor(secs / 60);
    return m ? `${m} min ${secs % 60} s` : `${secs} s`;
  }

  print() {
    window.print();
  }
}
