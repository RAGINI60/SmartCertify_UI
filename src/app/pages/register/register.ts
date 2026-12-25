import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { FormsModule, NgForm } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService, RegisterRequest } from '../../services/AuthService';

@Component({
  selector: 'app-register',
  imports: [FormsModule, RouterLink],
  templateUrl: './register.html',
  styleUrl: './register.css',
})
export class Register {
  private auth = inject(AuthService);
  private router = inject(Router);

  RegisterObj: RegisterRequest = { fullName: '', phoneNumber: '', username: '', password: '' };

  // Not sent to the API, only used to check the password was typed correctly
  confirmPassword = '';

  namePattern = "^[A-Za-z][A-Za-z .'-]*$";
  phonePattern = '^[0-9]{10}$';
  emailPattern = '^[^\\s@]+@[^\\s@]+\\.[^\\s@]{2,}$';
  // At least one lowercase, one uppercase, one digit and one special character
  passwordPattern = '^(?=.*[a-z])(?=.*[A-Z])(?=.*\\d)(?=.*[^A-Za-z\\d]).{8,}$';

  isLoading = signal(false);
  errorMessage = signal('');

  get passwordsMismatch(): boolean {
    return !!this.confirmPassword && this.confirmPassword !== this.RegisterObj.password;
  }

  onRegister(form: NgForm) {
    this.errorMessage.set('');
    if (form.invalid || this.passwordsMismatch) {
      form.control.markAllAsTouched();
      return;
    }

    this.isLoading.set(true);
    this.auth.register(this.RegisterObj).subscribe({
      next: () => {
        this.isLoading.set(false);
        this.router.navigate(['/login'], { queryParams: { registered: 1 } });
      },
      error: (error: HttpErrorResponse) => {
        this.isLoading.set(false);
        this.errorMessage.set(error.status === 0
          ? 'Unable to reach the server. Please try again later.'
          : apiErrorMessage(error, 'Registration failed. Please try again.'));
      },
    });
  }
}

/** Reads the message out of the API's error shapes: plain text, {message}, ProblemDetails, or validation errors. */
function apiErrorMessage(error: HttpErrorResponse, fallback: string): string {
  const e = error.error;
  if (typeof e === 'string') return e;
  if (e?.errors) return Object.values(e.errors as Record<string, string[]>).flat()[0] ?? fallback;
  return e?.message ?? e?.detail ?? e?.title ?? fallback;
}
