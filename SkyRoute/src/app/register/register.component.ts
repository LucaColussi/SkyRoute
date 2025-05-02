import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule, ReactiveFormsModule, FormBuilder, FormGroup, Validators } from '@angular/forms';
import { RouterLink, Router } from '@angular/router';
import { AuthService } from '../services/auth.service';
import { HttpClient } from '@angular/common/http';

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
  errorMessage: string = '';

  constructor(
    private fb: FormBuilder,
    private authService: AuthService,
    private router: Router,
    private http: HttpClient
  ) {
    this.registerForm = this.fb.group({
      firstName: ['', [Validators.required]],
      lastName: ['', [Validators.required]],
      email: ['', [Validators.required, Validators.email]],
      password: ['', [Validators.required]],
      birthDate: ['', [Validators.required]]
    });
  }
  
  test() {
    this.http.post('http://localhost:5001/test', {}).subscribe({
      next: (response: any) => {
        console.log('Test completato:', response);
      }
    });
  }

  register() {
    this.http.post('http://localhost:5001/register', this.registerForm.value).subscribe({
      next: (response: any) => {
        console.log('Registrazione completata:', response);
      }
    });
  }

  toggleForm(event: Event) {
    event.preventDefault();  // evita il reload
    this.isAirline = !this.isAirline;
  }

  onSubmit() {
    //registrazione
    this.register();
    console.log(this.registerForm.value);
    console.log('Registrazione completata');
    this.router.navigate(['/login']);
  }
}
