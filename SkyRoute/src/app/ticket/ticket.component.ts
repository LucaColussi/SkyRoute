// ticket.component.ts
import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';

type CategoryKey = 'adult' | 'child' | 'infant';

interface Passenger {
  type: string;
  index: number;
  salutation: string;
  firstName: string;
  lastName: string;
}

@Component({
  selector: 'app-ticket',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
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
    const minAllowed = cat === 'adult' ? 1 : 0;
    if (this.counts[cat] > minAllowed) {
      this.counts[cat]--;
      this.regeneratePassengers();
    }
  }

  selectSalutation(passenger: Passenger, title: string) {
    passenger.salutation = title;
  }

  private regeneratePassengers() {
    // Copia dell’array precedente per riutilizzare i dati già inseriti
    const old = [...this.passengers];
  
    this.passengers = [];
    let globalIndex = 1;
  
    // Per ogni categoria (adulti, bambini, neonati)
    for (const cat of this.categoryKeys) {
      const typeLabel = this.categories[cat].singular;
      // Ripeti tanti passeggeri quante ne indica counts[cat]
      for (let i = 0; i < this.counts[cat]; i++) {
        // Provo a pescare i valori dal precedente array, in base alla posizione globale
        const prev = old[globalIndex - 1];
  
        this.passengers.push({
          type: typeLabel,
          index: globalIndex,
          salutation: prev ? prev.salutation : '',
          firstName:  prev ? prev.firstName  : '',
          lastName:   prev ? prev.lastName   : ''
        });
  
        globalIndex++;
      }
    }
  }
  

  get allFieldsValid(): boolean {
    return this.passengers.every(p =>
      p.salutation.trim() !== '' &&
      p.firstName.trim()  !== '' &&
      p.lastName.trim()   !== ''
    );
  }
  
}
