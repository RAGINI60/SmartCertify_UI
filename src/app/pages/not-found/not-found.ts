import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'app-not-found',
  imports: [RouterLink],
  template: `
    <section class="container text-center py-5">
      <p class="display-1 fw-bold text-primary mb-0" aria-hidden="true">404</p>
      <h1 class="h3 mb-3">Page not found</h1>
      <p class="text-muted mb-4">The page you're looking for doesn't exist or has moved.</p>
      <a routerLink="/home" class="btn btn-primary">Go to home</a>
    </section>
  `,
})
export class NotFound {}
