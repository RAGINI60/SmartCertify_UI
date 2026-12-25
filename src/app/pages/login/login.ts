import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { FormsModule, NgForm } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AuthService } from '../../services/AuthService';

@Component({
  selector: 'app-login',
  imports: [FormsModule, RouterLink],
  templateUrl: './login.html',
  styleUrl: './login.css',
})
export class Login {
  private auth = inject(AuthService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);

  loginObj = { username: '', password: '' };

  emailPattern = '^[^\\s@]+@[^\\s@]+\\.[^\\s@]{2,}$';

  isLoading = signal(false);
  errorMessage = signal('');
  justRegistered = this.route.snapshot.queryParamMap.has('registered');   // set by the register page

  onLogin(form: NgForm) {
    this.errorMessage.set('');
    if (form.invalid) {
      form.control.markAllAsTouched();
      return;
    }

    this.isLoading.set(true);
    this.auth.login(this.loginObj.username, this.loginObj.password).subscribe({
      next: () => {
        this.isLoading.set(false);
        // Back to the page the guard sent them away from, if any (only internal paths)
        const returnUrl = this.route.snapshot.queryParamMap.get('returnUrl');
        this.router.navigateByUrl(returnUrl?.startsWith('/') && !returnUrl.startsWith('//') ? returnUrl : '/home');
      },
      error: (error: HttpErrorResponse) => {
        this.isLoading.set(false);
        if (error.status === 0) {
          this.errorMessage.set('Unable to reach the server. Please try again later.');
        } else if (error.status === 429) {
          this.errorMessage.set('Too many attempts. Please wait a minute and try again.');
        } else if (error.status === 400 || error.status === 401) {
          this.errorMessage.set('Invalid email or password.');
        } else {
          this.errorMessage.set('Something went wrong. Please try again.');
        }
      },
    });
  }
}
