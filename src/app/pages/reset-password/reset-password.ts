import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule, NgForm } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AuthService } from '../../services/AuthService';

@Component({
  selector: 'app-reset-password',
  imports: [FormsModule, RouterLink],
  templateUrl: './reset-password.html',
  styleUrl: './reset-password.css',
})
export class ResetPassword implements OnInit {
  private auth = inject(AuthService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);

  email = '';
  token = '';
  newPassword = '';
  confirmPassword = '';
  passwordPattern = '^(?=.*[a-z])(?=.*[A-Z])(?=.*\\d)(?=.*[^A-Za-z\\d]).{8,}$';
  isLoading = signal(false);
  errorMessage = signal('');
  successMessage = signal('');

  ngOnInit(): void {
    // The email link is /reset-password?token=...&email=...  (built in the API's ForgotPassword)
    const params = this.route.snapshot.queryParamMap;
    this.token = params.get('token') ?? '';
    this.email = params.get('email') ?? '';
    if (!this.token || !this.email) {
      this.errorMessage.set('This reset link is incomplete. Please request a new one.');
    }
  }

  get passwordsMismatch(): boolean {
    return !!this.confirmPassword && this.confirmPassword !== this.newPassword;
  }

  onSubmit(form: NgForm) {
    this.errorMessage.set('');
    if (form.invalid || this.passwordsMismatch) {
      form.control.markAllAsTouched();
      return;
    }

    this.isLoading.set(true);
    this.auth.resetPassword(this.email.trim(), this.token, this.newPassword).subscribe({
      next: res => {
        this.isLoading.set(false);
        this.successMessage.set(res?.message ?? 'Password has been reset successfully.');
        setTimeout(() => this.router.navigateByUrl('/login'), 2000);
      },
      error: (error: HttpErrorResponse) => {
        this.isLoading.set(false);
        if (error.status === 0) {
          this.errorMessage.set('Unable to reach the server. Please try again later.');
        } else if (error.status === 400) {
          this.errorMessage.set(error.error?.message ?? 'This reset link is invalid or has expired.');
        } else {
          this.errorMessage.set('Something went wrong. Please try again.');
        }
      },
    });
  }
}
