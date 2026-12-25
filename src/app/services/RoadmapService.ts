import { HttpClient, HttpParams, HttpResponse } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable, switchMap, takeWhile, timer } from 'rxjs';
import { CursorPage, StudyDocument } from '../models/roadmap';
import { environment } from '../../environments/environment';

@Injectable({
  providedIn: 'root',
})
export class RoadmapService {
  private apiUrl = `${environment.apiUrl}/study-materials`;

  constructor(private http: HttpClient) {}

  /** Uploads the PDF. The API answers 202 right away; the roadmap is built in the background. */
  upload(file: File): Observable<StudyDocument> {
    const formData = new FormData();
    formData.append('file', file);   // must match UploadStudyMaterialRequest.File in the controller
    return this.http.post<StudyDocument>(this.apiUrl, formData);
  }

  /** The user's documents, newest first. Pass the previous page's nextCursor to get the next page. */
  list(cursor: number | null = null, pageSize = 10): Observable<CursorPage<StudyDocument>> {
    let params = new HttpParams().set('pageSize', pageSize);
    if (cursor != null) params = params.set('cursor', cursor);
    return this.http.get<CursorPage<StudyDocument>>(this.apiUrl, { params });
  }

  delete(id: number): Observable<void> {
    return this.http.delete<void>(`${this.apiUrl}/${id}`);
  }

  get(id: number): Observable<StudyDocument> {
    return this.http.get<StudyDocument>(`${this.apiUrl}/${id}`);
  }

  /** Asks for the status every few seconds and stops by itself once it is Completed or Failed. */
  watch(id: number, everyMs = 4000): Observable<StudyDocument> {
    return timer(0, everyMs).pipe(
      switchMap(() => this.get(id)),
      takeWhile(d => d.status === 'Queued' || d.status === 'Processing', true), // true = also emit the final state
    );
  }

  retry(id: number): Observable<StudyDocument> {
    return this.http.post<StudyDocument>(`${this.apiUrl}/${id}/retry`, {});
  }

  /** The PDF as a Blob, plus headers so we can read the file name from Content-Disposition. */
  downloadPdf(id: number): Observable<HttpResponse<Blob>> {
    return this.http.get(`${this.apiUrl}/${id}/roadmap/pdf`, { responseType: 'blob', observe: 'response' });
  }
}
