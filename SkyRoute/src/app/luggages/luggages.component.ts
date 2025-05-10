import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'app-luggages',
  standalone: true,
  imports: [
    CommonModule,   // per ngClass, ngIf, ngFor, …
    RouterLink      // per usare [routerLink]
  ],
  templateUrl: './luggages.component.html',
  styleUrls: ['./luggages.component.css'],
})
export class LuggagesComponent {
  /** tiene traccia dell’opzione selezionata nella prima sezione */
  selectedCabin: 'priority' | 'smallBag' | null = null;

  /** chiamato al click di una delle due opzioni */
  selectCabin(option: 'priority' | 'smallBag') {
    this.selectedCabin = option;
  }
}
