import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { ExamService, examErrorMessage } from '../../services/ExamService';
import { ExamSummary } from '../../models/exam';

/** /my-exams — history of the user's tests with quick stats. */
@Component({
  selector: 'app-my-exams',
  imports: [RouterLink, DatePipe],
  templateUrl: './my-exams.html',
  styleUrl: './my-exams.css',
})
export class MyExams implements OnInit {
  private exams = inject(ExamService);

  readonly isMock = this.exams.isMock;

  items = signal<ExamSummary[]>([]);
  isLoading = signal(true);
  errorMessage = signal('');

  inProgress = computed(() => this.items().filter(e => e.status !== 'Completed'));
  completed = computed(() => this.items().filter(e => e.status === 'Completed'));
  passedCount = computed(() => this.completed().filter(e => e.passed).length);
  averageScore = computed(() => {
    const done = this.completed();
    return done.length ? Math.round(done.reduce((s, e) => s + e.scorePercent, 0) / done.length) : 0;
  });
  bestScore = computed(() => Math.max(0, ...this.completed().map(e => e.scorePercent)));

  ngOnInit(): void {
    this.load();
  }

  load() {
    this.isLoading.set(true);
    this.errorMessage.set('');
    this.exams.history().subscribe({
      next: list => { this.items.set(list); this.isLoading.set(false); },
      error: err => { this.isLoading.set(false); this.errorMessage.set(examErrorMessage(err, 'Could not load your exams.')); },
    });
  }

  /** Demo mode only: start over with an empty history. */
  resetDemo() {
    if (!confirm('Delete all demo exams stored in this browser?')) return;
    this.exams.resetMock();
    this.load();
  }
}
