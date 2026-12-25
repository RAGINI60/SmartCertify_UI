import { Routes } from '@angular/router';
import { Home } from './components/home/home';
import { Courses } from './components/courses/courses';
import { About } from './pages/about/about';
import { Login } from './pages/login/login';
import { Register } from './pages/register/register';
import { ResetPassword } from './pages/reset-password/reset-password';
import { ForgetPassword } from './pages/forget-password/forget-password';
import { ContactUs } from './pages/contact-us/contact-us';
import { VideoListComponent } from './pages/video-list/video-list';
import { RoadmapComponent } from './pages/roadmap/roadmap';
import { UpdateProfile } from './pages/update-profile/update-profile';
import { NotFound } from './pages/not-found/not-found';
import { ExamTake } from './pages/exam-take/exam-take';
import { ExamResultPage } from './pages/exam-result/exam-result';
import { MyExams } from './pages/my-exams/my-exams';
import { authGuard, guestGuard } from './guards/auth.guard';

export const routes: Routes = [
  { path: '', redirectTo: 'login', pathMatch: 'full' },

  // Only for logged-out users (a logged-in user is sent to /home)
  { path: 'login', component: Login, canActivate: [guestGuard] },
  { path: 'register', component: Register, canActivate: [guestGuard] },
  { path: 'forgot-password', component: ForgetPassword },
  { path: 'reset-password', component: ResetPassword },

  // Public pages
  { path: 'home', component: Home },
  { path: 'courses', component: Courses },
  { path: 'videos', component: VideoListComponent },
  { path: 'about', component: About },
  { path: 'contact-us', component: ContactUs },

  // Logged-in users only
  { path: 'roadmap', component: RoadmapComponent, canActivate: [authGuard] },
  { path: 'roadmap/:id', component: RoadmapComponent, canActivate: [authGuard] },
  { path: 'update-profile', component: UpdateProfile, canActivate: [authGuard] },

  // Exams ("Start a Test" on the courses page goes to exam/start/:courseId)
  { path: 'exam/start/:courseId', component: ExamTake, canActivate: [authGuard] },
  { path: 'exam/:examId/result', component: ExamResultPage, canActivate: [authGuard] },
  { path: 'exam/:examId', component: ExamTake, canActivate: [authGuard] },
  { path: 'my-exams', component: MyExams, canActivate: [authGuard] },

  // Anything else
  { path: '**', component: NotFound },
];
