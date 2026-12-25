import { Component, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { forkJoin, Observable, of } from 'rxjs';
import { UserService } from '../../services/UserService';
import { Profile } from '../../models/profile';
import { environment } from '../../../environments/environment';

@Component({
  selector: 'app-update-profile',
  imports: [CommonModule, ReactiveFormsModule],
  templateUrl: './update-profile.html',
  styleUrl: './update-profile.css',
})
export class UpdateProfile implements OnInit {
  readonly apiBase = environment.apiBase;
  profileForm: FormGroup;
  passwordForm: FormGroup;

  selectedFile: File | null = null;
  previewUrl = signal<string | null>(null);   // new picture preview, or the saved one
  isLoading = signal(true);
  isSaving = signal(false);
  successMessage = signal('');
  errorMessage = signal('');
  passwordMessage = signal('');

  constructor(private fb: FormBuilder, private userService: UserService, private router: Router) {
    this.profileForm = this.fb.group({
      username: [{ value: '', disabled: true }],     // email: shown but not editable
      fullName: ['', [Validators.required, Validators.maxLength(100), Validators.pattern(/^[a-zA-Z ]+$/)]],
      phoneNumber: ['', [Validators.required, Validators.pattern(/^[0-9]{10}$/)]],
    });

    this.passwordForm = this.fb.group({
      currentPassword: ['', Validators.required],
      newPassword: ['', [Validators.required,
        Validators.pattern(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,}$/)]],
    });
  }

  ngOnInit(): void {
    this.userService.getMyProfile().subscribe({
      next: profile => {
        this.fillForm(profile);
        this.isLoading.set(false);
      },
      error: err => this.handleError(err, 'Could not load your profile.'),
    });
  }

  onFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;

    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 2 * 1024 * 1024) {
      this.errorMessage.set('Please choose a JPG, PNG or WEBP image under 2 MB.');
      input.value = '';
      return;
    }
    this.errorMessage.set('');
    this.selectedFile = file;
    this.profileForm.markAsDirty();                  // enables Save even if only the picture changed

    const reader = new FileReader();
    reader.onload = () => this.previewUrl.set(reader.result as string);
    reader.readAsDataURL(file);
  }

  onSubmit(): void {
    if (this.profileForm.invalid) {
      this.profileForm.markAllAsTouched();
      return;
    }
    this.isSaving.set(true);
    this.successMessage.set('');
    this.errorMessage.set('');

    const { fullName, phoneNumber } = this.profileForm.getRawValue();
    const picture$: Observable<{ profilePictureUrl: string } | null> =
      this.selectedFile ? this.userService.uploadProfilePicture(this.selectedFile) : of(null);

    // Save the details and the picture together
    forkJoin({ profile: this.userService.updateMyProfile({ fullName, phoneNumber }), picture: picture$ })
      .subscribe({
        next: ({ profile, picture }) => {
          if (picture) profile.profilePictureUrl = picture.profilePictureUrl;
          this.fillForm(profile);
          this.userService.notifyProfileChanged(profile);   // header shows the new name/picture
          this.selectedFile = null;
          this.isSaving.set(false);
          this.successMessage.set('Profile updated successfully!');
        },
        error: err => {
          this.isSaving.set(false);
          this.handleError(err, 'Could not update your profile.');
        },
      });
  }

  onChangePassword(): void {
    if (this.passwordForm.invalid) {
      this.passwordForm.markAllAsTouched();
      return;
    }
    const { currentPassword, newPassword } = this.passwordForm.value;
    this.userService.changePassword(currentPassword, newPassword).subscribe({
      next: res => {
        this.passwordMessage.set(res.message);
        this.passwordForm.reset();
      },
      error: err => this.passwordMessage.set(typeof err.error === 'string' ? err.error : 'Could not change password.'),
    });
  }

  // Shortcut for showing field errors in the template
  showError(field: string): boolean {
    const c = this.profileForm.get(field);
    return !!c && c.invalid && (c.touched || c.dirty);
  }

  private fillForm(p: Profile): void {
    this.profileForm.reset({ username: p.username, fullName: p.fullName, phoneNumber: p.phoneNumber });
    this.previewUrl.set(p.profilePictureUrl ? this.apiBase + p.profilePictureUrl : null);
  }

  private handleError(err: any, fallback: string): void {
    this.isLoading.set(false);
    if (err.status === 401) return;                  // the interceptor already sent the user to /login
    this.errorMessage.set(typeof err.error === 'string' ? err.error : fallback);
  }
}