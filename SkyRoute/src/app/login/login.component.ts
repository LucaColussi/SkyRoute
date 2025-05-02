import { Component } from '@angular/core';
import { RouterLink, Router } from '@angular/router';
import { FormsModule, ReactiveFormsModule, FormBuilder, FormGroup, Validators } from '@angular/forms';
import { AuthService } from '../services/auth.service';
import { HttpClient } from '@angular/common/http';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [RouterLink, FormsModule, ReactiveFormsModule],
  templateUrl: './login.component.html',
  styleUrl: './login.component.css'
})

export class LoginComponent {
  
  loginForm: FormGroup;
  errorMessage: string = '';

  constructor(
    private fb: FormBuilder,
    private authService: AuthService,
    private router: Router,
    private http: HttpClient
  ) {
    this.loginForm = this.fb.group({
      email: ['', [Validators.required, Validators.email]],
      password: ['', [Validators.required]]
    });
  }

  login() {
    this.http.post('http://localhost:5001/login', this.loginForm.value).subscribe({
      next: (response: any) => {
        console.log('Login completato:', response);
      },
      error: (error) => {
        console.error('Errore durante il login:', error);
        this.errorMessage = 'Errore durante il login. Riprova.';
      }
    });
  }

  onSubmit() {
    if (this.loginForm.valid) {
      console.log('Tentativo di login', this.loginForm.value);
      this.login();
      this.router.navigate(['/home']);
    } else {
      console.log('Form non valido');
    }
  }
}
