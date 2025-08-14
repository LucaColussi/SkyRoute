import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';

@Injectable({ providedIn: 'root' })
export class AdminService {
  private apiUrl = environment.apiUrl;

  constructor(private http: HttpClient) {}

  deleteUserByEmail(email: string): Observable<any> {
    return this.http.delete(`${this.apiUrl}/admin/users/${encodeURIComponent(email)}`);
  }

  checkUserExists(email: string): Observable<{ email: string; exists: boolean }>{
    return this.http.get<{ email: string; exists: boolean }>(`${this.apiUrl}/admin/users/${encodeURIComponent(email)}/exists`);
  }
}

