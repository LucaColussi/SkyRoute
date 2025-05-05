import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';

type CategoryKey = 'adult' | 'child' | 'infant';
interface Passenger {
  type: string;
  index: number;
}

@Component({
  selector: 'app-ticket',
  standalone: true,
  imports: [CommonModule, RouterLink],
  templateUrl: './ticket.component.html',
  styleUrls: ['./ticket.component.css']
})
export class TicketComponent implements OnInit {
  counts: Record<CategoryKey, number> = {
    adult: 1,
    child: 0,
    infant: 0
  };

  categories: Record<CategoryKey, {
    label: string;
    subtitle: string;
    singular: string;
  }> = {
    adult:  { label: 'Adulti',  subtitle: 'Maggiori di 16 anni', singular: 'Adulto'  },
    child:  { label: 'Bambini', subtitle: 'Da 2 a 15 anni',     singular: 'Bambino' },
    infant: { label: 'Neonati', subtitle: 'Minori di 2 anni',    singular: 'Neonato' }
  };

  categoryKeys: CategoryKey[] = ['adult','child','infant'];
  passengers: Passenger[] = [];

  ngOnInit() {
    this.regeneratePassengers();
  }

  increment(cat: CategoryKey) {
    this.counts[cat]++;
    this.regeneratePassengers();
  }

  decrement(cat: CategoryKey) {
    // solo se non sto abbassando adult sotto 1, o child/infant sotto 0
    const minAllowed = cat === 'adult' ? 1 : 0;
    if (this.counts[cat] > minAllowed) {
      this.counts[cat]--;
      this.regeneratePassengers();
    }
  }

  private regeneratePassengers() {
    this.passengers = [];
    for (const cat of this.categoryKeys) {
      const typeLabel = this.categories[cat].singular;
      for (let i = 1; i <= this.counts[cat]; i++) {
        this.passengers.push({ type: typeLabel, index: i });
      }
    }
  }
}
