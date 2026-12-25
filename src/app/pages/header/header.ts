import { Component, computed, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink, RouterLinkActive } from '@angular/router';
import { AuthService } from '../../services/AuthService';
import { UserService } from '../../services/UserService';
import { Profile } from '../../models/profile';
import { environment } from '../../../environments/environment';

@Component({
  selector: 'app-header',
  imports: [RouterLink, RouterLinkActive, FormsModule],
  templateUrl: './header.html',
  styleUrl: './header.css',
})
export class Header {
  private auth = inject(AuthService);
  private users = inject(UserService);
  private router = inject(Router);

  searchText = '';
  profile = signal<Profile | null>(null);

  readonly isLoggedIn = computed(() => !!this.auth.session());
  readonly isAdmin = this.auth.isAdmin;

  /** Name shown in the menu: full name from the profile, else the email from the token. */
  readonly displayName = computed(() => this.profile()?.fullName || this.auth.session()?.username || 'Account');
  readonly avatarUrl = computed(() => {
    const url = this.profile()?.profilePictureUrl;
    return url ? environment.apiBase + url : null;
  });
  readonly initials = computed(() =>
    this.displayName().split(/[\s@.]+/).filter(Boolean).slice(0, 2).map(p => p[0].toUpperCase()).join(''));

  constructor() {
    // Load the name/avatar whenever someone logs in; clear it when they log out
    effect(() => {
      if (this.auth.session()) {
        this.users.getMyProfile().subscribe({ next: p => this.profile.set(p), error: () => this.profile.set(null) });
      } else {
        this.profile.set(null);
      }
    });
    // The update-profile page tells us when the name/picture changes
    this.users.profileChanged$.subscribe(p => this.profile.set(p));
  }

  onLogout() {
    this.auth.logout();
  }

  onSearch() {
    const term = this.searchText.trim();
    this.router.navigate(['/courses'], { queryParams: { search: term || null } });
  }
}
