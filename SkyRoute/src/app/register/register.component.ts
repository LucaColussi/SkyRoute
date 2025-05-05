import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule, ReactiveFormsModule, FormBuilder, FormGroup, Validators } from '@angular/forms';
import { RouterLink, Router } from '@angular/router';
import { AuthService } from '../services/auth.service';

@Component({
  selector: 'app-register',
  standalone: true,
  imports: [CommonModule, FormsModule, ReactiveFormsModule, RouterLink],
  templateUrl: './register.component.html',
  styleUrls: ['./register.component.css']
})

export class RegisterComponent {
  // false = form passeggero, true = form compagnia aerea
  isAirline = false;
  registerForm: FormGroup;
  airlineFormGroup: FormGroup;
  errorMessage: string = '';

  constructor(
    private fb: FormBuilder,
    private authService: AuthService,
    private router: Router
  ) {
    this.registerForm = this.fb.group({
      firstName: ['', [Validators.required]],
      lastName: ['', [Validators.required]],
      email: ['', [Validators.required, Validators.email]],
      password: ['', [Validators.required]],
      birthDate: ['', [Validators.required]]
    });

    this.airlineFormGroup = this.fb.group({
      name: ['', [Validators.required]],
      iataCode: ['', [Validators.required, Validators.maxLength(3)]],
      icaoCode: ['', [Validators.required, Validators.maxLength(4)]],
      country: ['', [Validators.required]],
      email: ['', [Validators.required, Validators.email]],
      password: ['', [Validators.required]]
    });
  }

  register() {
    if (this.isAirline) {
      if (this.airlineFormGroup.valid) {
        // Registrazione compagnia aerea
        this.authService.registerAirline(this.airlineFormGroup.value).subscribe({
          next: (response) => {
            console.log('Richiesta di registrazione compagnia aerea inviata:', response);
            this.router.navigate(['/login']);
          },
          error: (error) => {
            console.error('Errore durante la registrazione della compagnia aerea:', error);
            this.errorMessage = 'Errore durante la registrazione. Riprova.';
          }
        });
      }
    } else {
      if (this.registerForm.valid) {
        // Registrazione passeggero
        this.authService.register(this.registerForm.value).subscribe({
          next: (response) => {
            console.log('Registrazione completata:', response);
            if (response && response.access_token) {
              this.router.navigate(['/']);
            } else {
              this.router.navigate(['/login']);
            }
          },
          error: (error) => {
            console.error('Errore durante la registrazione:', error);
            this.errorMessage = 'Errore durante la registrazione. Riprova.';
          }
        });
      }
    }
  }

  toggleForm(event: Event) {
    event.preventDefault();  // evita il reload
    this.isAirline = !this.isAirline;
    this.errorMessage = '';
  }

  onSubmit() {
    this.register();
  }
}
