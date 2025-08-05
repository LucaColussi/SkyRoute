import { Component } from '@angular/core';
import { RouterLink, Router } from '@angular/router';
import { FormsModule, ReactiveFormsModule, FormBuilder, FormGroup, Validators } from '@angular/forms';
import { AuthService } from '../services/auth.service';
import { HttpClient } from '@angular/common/http';
import { CommonModule } from '@angular/common';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [RouterLink, FormsModule, ReactiveFormsModule, CommonModule],
  templateUrl: './login.component.html',
  styleUrl: './login.component.css'
})

export class LoginComponent {
  
  loginForm: FormGroup;
  errorMessage: string = '';

  constructor(
    private fb: FormBuilder,
    private authService: AuthService,
    private router: Router
  ) {
    this.loginForm = this.fb.group({
      email: ['', [Validators.required, Validators.email]],
      password: ['', [Validators.required]]
    });

    // Pulisce il messaggio di errore quando l'utente modifica i campi
    this.loginForm.valueChanges.subscribe(() => {
      if (this.errorMessage) {
        this.errorMessage = '';
      }
    });
  }

  login() {
    if (this.loginForm.valid) {
      this.errorMessage = ''; // Reset del messaggio di errore
      this.authService.login(this.loginForm.value).subscribe({
        next: (response) => {
          console.log('Login completato:', response);
          if (response && response.user && response.user.type === 'airline') {
            // Controlla se è il primo accesso
            if (response.user.isFirstLogin) {
              // Reindirizza al cambio password obbligatorio
              this.router.navigate(['/first-login-password-change']);
            } else {
              this.router.navigate(['/airline-dashboard']);
            }
          } else {
            this.router.navigate(['/']);
          }
        },
        error: (error) => {
          console.error('Errore durante il login:', error);
          // Gestione di messaggi di errore più specifici
          if (error.status === 401) {
            this.errorMessage = 'Email o password non corretti. Verifica le tue credenziali.';
          } else if (error.status === 404) {
            this.errorMessage = 'Account non trovato. Verifica la tua email.';
          } else if (error.status === 400) {
            this.errorMessage = 'Dati inseriti non validi. Controlla email e password.';
          } else {
            this.errorMessage = 'Errore durante il login. Riprova più tardi.';
          }
        }
      });
    } else {
      this.errorMessage = 'Compila tutti i campi richiesti.';
    }
  }

  onSubmit() {
    this.login();
  }
}
