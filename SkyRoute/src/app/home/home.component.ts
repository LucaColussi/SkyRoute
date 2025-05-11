import { Component, OnInit } from '@angular/core';
import { RouterLink, Router } from '@angular/router';
import { AuthService } from '../services/auth.service';
import { CommonModule } from '@angular/common';

@Component({
  selector: 'app-home',
  standalone: true,
  imports: [RouterLink, CommonModule],
  templateUrl: './home.component.html',
  styleUrl: './home.component.css'
})
export class HomeComponent implements OnInit {
  isLoggedIn = false;
  userName: string = '';
  userType: string = '';

  constructor(
    private authService: AuthService,
    private router: Router
  ) {}

  ngOnInit() {
    this.isLoggedIn = this.authService.isLoggedIn();
    if (this.isLoggedIn) {
      const currentUser = this.authService.getCurrentUserFromStorage();
      if (currentUser && currentUser.user) {
        // Se l'utente ha firstName, è un passeggero
        if (currentUser.user.firstName) {
          this.userName = currentUser.user.firstName || '';
          this.userType = 'passenger';
        } 
        // Se l'utente ha name, è una compagnia aerea
        else if (currentUser.user.name) {
          this.userName = currentUser.user.name || '';
          this.userType = 'airline';
        }
      }
    }
  }

  navigateToProfile() {
    if (this.userType === 'airline') {
      this.router.navigate(['/airline-dashboard']);
    } else {
      this.router.navigate(['/user-page']);
    }
  }

  logout() {
    this.authService.logout();
    this.isLoggedIn = false;
    this.router.navigate(['/login']);
  }
}
