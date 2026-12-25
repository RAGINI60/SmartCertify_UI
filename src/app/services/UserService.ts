import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, Subject, tap } from 'rxjs';
import { Profile } from '../models/profile';
import { environment } from '../../environments/environment';

@Injectable({ providedIn: 'root' })
export class UserService {
  private http = inject(HttpClient);
  private apiUrl = `${environment.apiUrl}/User`;

  /** Fires after the profile is saved, so the header can update the name/avatar right away. */
  readonly profileChanged$ = new Subject<Profile>();

  uploadProfilePicture(file: File): Observable<{ profilePictureUrl: string }> {
    const formData = new FormData();
    formData.append('file', file);
    return this.http.post<{ profilePictureUrl: string }>(`${this.apiUrl}/profile-picture`, formData);
  }

  getMyProfile(): Observable<Profile> {
    return this.http.get<Profile>(`${this.apiUrl}/me`);
  }

  updateMyProfile(data: { fullName: string; phoneNumber: string }): Observable<Profile> {
    return this.http.put<Profile>(`${this.apiUrl}/me`, data);
  }

  changePassword(currentPassword: string, newPassword: string) {
    return this.http.put<{ message: string }>(`${this.apiUrl}/change-password`, { currentPassword, newPassword });
  }

  notifyProfileChanged(profile: Profile): void {
    this.profileChanged$.next(profile);
  }
}
