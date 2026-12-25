import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { Subscription } from 'rxjs';
import { RoadmapService } from '../../services/RoadmapService';
import { StudyDocument } from '../../models/roadmap';

/** What the download button shows. */
type DownloadState = 'no-document' | 'preparing' | 'ready' | 'downloading' | 'failed';

/**
 * /roadmap      → upload a new PDF
 * /roadmap/:id  → show that document (progress, roadmap, download). The id is in the URL,
 *                 so leaving the page or refreshing never loses the user's roadmap.
 */
@Component({
  selector: 'app-roadmap',
  imports: [DatePipe],
  templateUrl: './roadmap.html',
  styleUrl: './roadmap.css',
})
export class RoadmapComponent implements OnInit {
  private roadmapService = inject(RoadmapService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private destroyRef = inject(DestroyRef);
  private watchSub?: Subscription;

  private readonly maxMb = 20;              // same as StudyMaterials:MaxUploadMb in the API
  selectedFile: File | null = null;

  errorMessage = signal('');
  hint = signal('');                        // friendly note when the download button is clicked too early
  isUploading = signal(false);
  isDownloading = signal(false);
  isLoadingDocument = signal(false);
  document = signal<StudyDocument | null>(null);

  // "My roadmaps" list (cursor-paged)
  myDocs = signal<StudyDocument[]>([]);
  nextCursor = signal<number | null>(null);
  hasMore = signal(false);
  isLoadingList = signal(true);

  roadmap = computed(() => this.document()?.roadmap ?? null);
  isWorking = computed(() => {
    const s = this.document()?.status;
    return this.isUploading() || s === 'Queued' || s === 'Processing';
  });

  downloadState = computed<DownloadState>(() => {
    const doc = this.document();
    if (this.isDownloading()) return 'downloading';
    if (this.isUploading()) return 'preparing';
    if (!doc) return 'no-document';
    if (doc.status === 'Failed') return 'failed';
    if (doc.status === 'Completed' && doc.roadmap) return 'ready';
    return 'preparing';
  });

  totalHours = computed(() => (this.roadmap()?.modules ?? []).reduce((sum, m) => sum + (m.estimatedHours || 0), 0));

  ngOnInit(): void {
    this.loadMyDocs();

    // React to /roadmap ↔ /roadmap/:id without recreating the component
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(params => {
      const id = Number(params.get('id'));
      this.watchSub?.unsubscribe();
      this.errorMessage.set('');
      this.hint.set('');
      if (id > 0) {
        this.openDocument(id);
      } else {
        this.document.set(null);
      }
    });
  }

  // ───────── My roadmaps ─────────

  loadMyDocs(more = false) {
    this.isLoadingList.set(true);
    this.roadmapService.list(more ? this.nextCursor() : null).subscribe({
      next: page => {
        this.myDocs.set(more ? [...this.myDocs(), ...page.items] : page.items);
        this.nextCursor.set(page.nextCursor);
        this.hasMore.set(page.hasMore);
        this.isLoadingList.set(false);
      },
      error: () => this.isLoadingList.set(false),
    });
  }

  open(doc: StudyDocument) {
    this.router.navigate(['/roadmap', doc.id]);
  }

  newRoadmap() {
    this.selectedFile = null;
    this.router.navigate(['/roadmap']);
  }

  deleteDoc(doc: StudyDocument, event: Event) {
    event.stopPropagation();
    if (!confirm(`Delete "${doc.fileName}" and its roadmap? This can't be undone.`)) return;

    this.roadmapService.delete(doc.id).subscribe({
      next: () => {
        this.myDocs.update(list => list.filter(d => d.id !== doc.id));
        if (this.document()?.id === doc.id) this.newRoadmap();
      },
      error: err => this.errorMessage.set(this.readError(err, 'Could not delete the document.')),
    });
  }

  // ───────── One document ─────────

  private openDocument(id: number) {
    this.isLoadingDocument.set(this.document()?.id !== id);
    this.roadmapService.get(id).subscribe({
      next: doc => {
        this.isLoadingDocument.set(false);
        this.document.set(doc);
        if (doc.status === 'Queued' || doc.status === 'Processing') this.startWatching(doc.id);
      },
      error: err => {
        this.isLoadingDocument.set(false);
        this.document.set(null);
        this.errorMessage.set(err.status === 404 ? 'That roadmap was not found.' : this.readError(err, 'Could not load the roadmap.'));
      },
    });
  }

  onFileSelected(event: Event) {
    const file = (event.target as HTMLInputElement).files?.[0] ?? null;
    this.errorMessage.set('');
    this.selectedFile = null;
    if (!file) return;

    if (!file.name.toLowerCase().endsWith('.pdf')) { this.errorMessage.set('Only PDF files are supported.'); return; }
    if (file.size > this.maxMb * 1024 * 1024) { this.errorMessage.set(`File must be under ${this.maxMb} MB.`); return; }
    this.selectedFile = file;
  }

  generate() {
    if (!this.selectedFile || this.isWorking()) return;
    this.isUploading.set(true);
    this.document.set(null);
    this.errorMessage.set('');
    this.hint.set('');

    this.roadmapService.upload(this.selectedFile).subscribe({
      next: doc => {
        this.isUploading.set(false);
        this.selectedFile = null;
        this.myDocs.update(list => [doc, ...list]);
        this.document.set(doc);
        this.router.navigate(['/roadmap', doc.id]);   // the id is now in the URL; paramMap starts watching
      },
      error: err => {
        this.isUploading.set(false);
        this.errorMessage.set(err.status === 429
          ? 'You have uploaded several PDFs recently. Please wait a few minutes and try again.'
          : this.readError(err, 'Could not upload the PDF.'));
      },
    });
  }

  retry() {
    const doc = this.document();
    if (!doc) return;
    this.errorMessage.set('');
    this.roadmapService.retry(doc.id).subscribe({
      next: d => { this.setDocument(d); this.startWatching(d.id); },
      error: err => this.errorMessage.set(this.readError(err, 'Could not restart processing.')),
    });
  }

  /** The button always looks active; it only downloads when the roadmap is ready, otherwise it explains why. */
  download() {
    const doc = this.document();
    switch (this.downloadState()) {
      case 'no-document':
        this.hint.set('Upload a PDF and generate your roadmap first. The download unlocks when it is ready.');
        return;
      case 'preparing':
        this.hint.set('Your roadmap is still being generated. The download will unlock automatically when it is ready.');
        return;
      case 'failed':
        this.hint.set('The roadmap could not be generated. Use "Try again" above, then download.');
        return;
      case 'downloading':
        return;
    }
    if (!doc) return;

    this.hint.set('');
    this.isDownloading.set(true);
    this.roadmapService.downloadPdf(doc.id).subscribe({
      next: res => {
        this.isDownloading.set(false);
        const fromHeader = /filename\*?=(?:UTF-8'')?"?([^";]+)"?/i.exec(res.headers.get('content-disposition') ?? '')?.[1];
        const fileName = fromHeader ? decodeURIComponent(fromHeader) : `${doc.fileName.replace(/\.pdf$/i, '')}-roadmap.pdf`;
        this.saveBlob(res.body!, fileName);
      },
      error: err => {
        this.isDownloading.set(false);
        this.errorMessage.set(err.status === 409 ? 'The roadmap is not ready yet.' : 'Could not download the PDF. Please try again.');
      },
    });
  }

  private startWatching(id: number) {
    this.watchSub?.unsubscribe();
    this.watchSub = this.roadmapService.watch(id)
      .pipe(takeUntilDestroyed(this.destroyRef))   // stop asking when the user leaves the page
      .subscribe({
        next: d => {
          this.setDocument(d);
          if (d.status === 'Completed') this.hint.set('');
        },
        error: err => this.errorMessage.set(this.readError(err, 'Lost connection while checking progress.')),
      });
  }

  /** Updates the open document and its row in "My roadmaps". */
  private setDocument(d: StudyDocument) {
    this.document.set(d);
    this.myDocs.update(list => list.map(x => (x.id === d.id ? { ...x, status: d.status, statusMessage: d.statusMessage } : x)));
  }

  private saveBlob(blob: Blob, fileName: string) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    a.click();
    URL.revokeObjectURL(url);
  }

  /** Plain-text errors from the controllers, or ProblemDetails ({ detail }) from the global handler. */
  private readError(err: any, fallback: string): string {
    const e = err?.error;
    if (typeof e === 'string' && e) return e;
    return e?.detail || e?.message || fallback;
  }
}
