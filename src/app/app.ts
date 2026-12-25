import { Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { Header } from './pages/header/header';
import { Footer } from './pages/footer/footer';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, Header, Footer],     // pages are loaded by the router, not imported here
  templateUrl: './app.html',
  styleUrl: './app.css'
})
export class App {}
