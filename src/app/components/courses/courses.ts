import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { Course } from '../../models/course';
import { CoursesService } from '../../services/CoursesService';
import { AuthService } from '../../services/AuthService';
import { TechFilter } from '../../tech-filter/tech-filter';

@Component({
  selector: 'app-courses',
  imports: [FormsModule, TechFilter],
  templateUrl: './courses.html',
  styleUrl: './courses.css',
})
export class Courses implements OnInit {
  private courseService = inject(CoursesService);
  private auth = inject(AuthService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);
  private destroyRef = inject(DestroyRef);

  courses = signal<Course[]>([]);
  filteredCourses = signal<Course[]>([]);
  isLoading = signal(true);
  errorMessage = signal('');

  onlyAvailableTest = false;
  technologySelected = '';
  searchText = '';

  techData = [
    { name: 'Angular', image: 'assets/angular.svg' },
    { name: 'React', image: 'assets/react.svg' },
    { name: 'Java', image: 'assets/java.svg' },
    { name: 'Sql', image: 'assets/sql.svg' },
  ];

  ngOnInit(): void {
    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(params => {
      this.searchText = params.get('search') || '';
      this.applyFilters();
    });
    this.loadCourses();
  }

  onTechSelected(tech: string): void {
    this.technologySelected = tech;
    this.applyFilters();
  }

  applyFilters() {
    const search = this.searchText.toLowerCase();
    let filtered = this.courses().filter(course => {
      if (this.technologySelected && !course.title.toLowerCase().includes(this.technologySelected.toLowerCase())) {
        return false;
      }
      if (search && !course.title.toLowerCase().includes(search) &&
          !(course.description ?? '').toLowerCase().includes(search)) {
        return false;
      }
      return true;
    });
    if (this.onlyAvailableTest) {
      filtered = filtered.filter(course => !!course.questionCount);
    }
    this.filteredCourses.set(filtered);
  }

  loadCourses() {
    this.isLoading.set(true);
    this.errorMessage.set('');
    this.courseService.getCourses().subscribe({
      next: courses => {
        this.courses.set(courses);
        this.applyFilters();
        this.isLoading.set(false);
      },
      error: () => {
        this.isLoading.set(false);
        this.errorMessage.set('Could not load courses. Please check your connection and try again.');
      },
    });
  }

  startTest(courseId: number) {
    const target = `/exam/start/${courseId}`;
    if (!this.auth.isLoggedIn()) {
      // After logging in, the login page brings them straight back to the test
      this.router.navigate(['/login'], { queryParams: { returnUrl: target } });
      return;
    }
    this.router.navigateByUrl(target);
  }
}
