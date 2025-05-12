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
  selectedOptions = new Set<string>();

  selectOption(optionId: string) {
    // Se sto cliccando una delle due opzioni "inside"/"small",
    // svuoto l'altra prima di toggle-lare la corrente
    if (optionId === 'inside' || optionId === 'small') {
      const other = optionId === 'inside' ? 'small' : 'inside';
      this.selectedOptions.delete(other);
    }

    // Toggle della corrente
    if (this.selectedOptions.has(optionId)) {
      this.selectedOptions.delete(optionId);
    } else {
      this.selectedOptions.add(optionId);
    }
  }
}

