import { Component, inject, signal } from '@angular/core';
import { FormsModule, NgForm } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../services/AuthService';

@Component({
  selector: 'app-forget-password',
  imports: [FormsModule, RouterLink],     // RouterLink makes "Back to Login" work
  templateUrl: './forget-password.html',
  styleUrl: './forget-password.css',
})
export class ForgetPassword {
  private auth = inject(AuthService);

  email = '';
  emailPattern = '^[^\\s@]+@[^\\s@]+\\.[^\\s@]{2,}$';

  isLoading = signal(false);
  successMessage = signal('');
  errorMessage = signal('');

  onSubmit(form: NgForm) {
    this.errorMessage.set('');
    this.successMessage.set('');
    if (form.invalid) {
      form.control.markAllAsTouched();
      return;
    }

    this.isLoading.set(true);
    this.auth.forgotPassword(this.email).subscribe({
      next: res => {
        this.isLoading.set(false);
        // The API says the same thing whether or not the email exists (so emails can't be probed)
        this.successMessage.set(res?.message ?? 'If that email is registered, a reset link has been sent.');
      },
      error: err => {
        this.isLoading.set(false);
        this.errorMessage.set(err.status === 429
          ? 'Too many attempts. Please wait a minute and try again.'
          : 'Failed to send password reset link.');
      },
    });
  }
}
