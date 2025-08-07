import { Component } from '@angular/core';
import { Router } from '@angular/router';
import { FormBuilder, FormGroup, Validators, ReactiveFormsModule } from '@angular/forms';
import { AuthService } from '../services/auth.service';
import { CommonModule } from '@angular/common';
import { HttpClient } from '@angular/common/http';

@Component({
  selector: 'app-first-login-password-change',
  standalone: true,
  imports: [ReactiveFormsModule, CommonModule],
  templateUrl: './first-login-password-change.component.html',
  styleUrl: './first-login-password-change.component.css'
})
export class FirstLoginPasswordChangeComponent {
  passwordForm: FormGroup;
  errorMessage: string = '';
  isLoading: boolean = false;
  successMessage: string = '';

  constructor(
    private fb: FormBuilder,
    private authService: AuthService,
    private router: Router,
    private http: HttpClient
  ) {
    this.passwordForm = this.fb.group({
      newPassword: ['', [Validators.required, Validators.minLength(8)]],
      confirmPassword: ['', [Validators.required]]
    }, { validators: this.passwordMatchValidator });

    // Pulisce i messaggi quando l'utente modifica i campi
    this.passwordForm.valueChanges.subscribe(() => {
      if (this.errorMessage) {
        this.errorMessage = '';
      }
      if (this.successMessage) {
        this.successMessage = '';
      }
    });
  }

  // Validator personalizzato per verificare che le password coincidano
  passwordMatchValidator(form: FormGroup) {
    const newPassword = form.get('newPassword');
    const confirmPassword = form.get('confirmPassword');
    
    if (newPassword && confirmPassword && newPassword.value !== confirmPassword.value) {
      return { passwordMismatch: true };
    }
    return null;
  }

  changePassword() {
    if (this.passwordForm.valid) {
      this.isLoading = true;
      this.errorMessage = '';
      
      const newPassword = this.passwordForm.get('newPassword')?.value;
      
      // Ottieni il token dall'AuthService
      const token = this.authService.getToken();
      if (!token) {
        this.errorMessage = 'Sessione scaduta. Effettua nuovamente il login.';
        this.router.navigate(['/login']);
        return;
      }

      // Chiamata API per cambiare la password
      this.http.put('http://localhost:5001/airline/first-login/change-password', 
        { newPassword: newPassword },
        { 
          headers: { 
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json'
          }
        }
      ).subscribe({
        next: (response: any) => {
          console.log('Password cambiata con successo:', response);
          this.successMessage = 'Password cambiata con successo! Reindirizzamento in corso...';
          
          // Aggiorna le informazioni dell'utente nel AuthService
          this.authService.refreshUserInfo().subscribe(() => {
            // Reindirizza alla dashboard dopo 2 secondi
            setTimeout(() => {
              this.router.navigate(['/airline-dashboard']);
            }, 2000);
          });
        },
        error: (error) => {
          console.error('Errore durante il cambio password:', error);
          this.isLoading = false;
          
          if (error.status === 403) {
            this.errorMessage = 'Operazione non consentita. Il primo accesso potrebbe essere già stato completato.';
          } else if (error.status === 400) {
            this.errorMessage = 'Dati non validi. Verifica che la password rispetti i requisiti.';
          } else {
            this.errorMessage = 'Errore durante il cambio password. Riprova più tardi.';
          }
        }
      });
    } else {
      // Mostra errori di validazione
      if (this.passwordForm.hasError('passwordMismatch')) {
        this.errorMessage = 'Le password non coincidono.';
      } else if (this.passwordForm.get('newPassword')?.hasError('minlength')) {
        this.errorMessage = 'La password deve essere di almeno 8 caratteri.';
      } else {
        this.errorMessage = 'Compila tutti i campi richiesti.';
      }
    }
  }

  onSubmit() {
    this.changePassword();
  }

  // Metodo per verificare se è possibile procedere
  canProceed(): boolean {
    return this.passwordForm.valid && !this.isLoading;
  }
}
