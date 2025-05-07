// seats.component.ts
import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';

@Component({
  selector: 'app-seats',
  standalone: true,
  imports: [CommonModule, RouterModule],
  templateUrl: './seats.component.html',
  styleUrls: ['./seats.component.css']
})
export class SeatsComponent {
  // 'best' for choosing best seats, 'random' for random assignment
  selectedOption: 'best' | 'random' | null = null;

  selectOption(option: 'best' | 'random'): void {
    this.selectedOption = option;
  }
}