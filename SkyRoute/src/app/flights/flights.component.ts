import { Component } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';


@Component({
  selector: 'app-flights',
  standalone: true,
  imports: [FormsModule, RouterLink],
  templateUrl: './flights.component.html',
  styleUrls: ['./flights.component.css']
})
export class FlightsComponent {
  departureTime = '';
  arrivalTime   = '';
  priceRange: number = 0;

  onDepartureChange(newDep: string) {
    this.departureTime = newDep;
    // se arrival è già prima di dep, lo riallineo a dep
    if (this.arrivalTime && this.arrivalTime < newDep) {
      this.arrivalTime = newDep;
    }
  }

  onArrivalChange(newArr: string) {
    this.arrivalTime = newArr;
    // se dep è già dopo arr, lo riallineo ad arr
    if (this.departureTime && this.departureTime > newArr) {
      this.departureTime = newArr;
    }
  }

  departureTime2 = '';
  arrivalTime2   = '';

  onDepartureChange2(newDep: string) {
    this.departureTime2 = newDep;
    // se arrival è già prima di dep, lo riallineo a dep
    if (this.arrivalTime2 && this.arrivalTime2 < newDep) {
      this.arrivalTime2 = newDep;
    }
  }

  onArrivalChange2(newArr: string) {
    this.arrivalTime2 = newArr;
    // se dep è già dopo arr, lo riallineo ad arr
    if (this.departureTime2 && this.departureTime2 > newArr) {
      this.departureTime2 = newArr;
    }
  }
  minPrice: number | null = null;
  maxPrice: number | null = null;

  onMinPriceChange(newMin: any) {
    const parsed = newMin === '' || newMin === null ? null : +newMin;
    this.minPrice = (parsed !== null && parsed < 0) ? 0 : parsed;
  }

  onMaxPriceChange(newMax: any) {
    const parsed = newMax === '' || newMax === null ? null : +newMax;
    this.maxPrice = (parsed !== null && parsed < 0) ? 0 : parsed;
  }

  onMinBlur() {
    if (
      this.minPrice !== null &&
      this.maxPrice !== null &&
      this.maxPrice < this.minPrice
    ) {
      this.maxPrice = this.minPrice;
    }
  }

  onMaxBlur() {
    if (
      this.maxPrice !== null &&
      this.minPrice !== null &&
      this.minPrice > this.maxPrice
    ) {
      this.minPrice = this.maxPrice;
    }
  }

  // blocca il segno meno (e altri tasti indesiderati)
  preventMinus(event: KeyboardEvent) {
    const blocked = ['-','e','+'];
    if (blocked.includes(event.key)) {
      event.preventDefault();
    }
  }

  // blocca anche il paste di un valore che inizia con "-"
  preventPasteNegative(event: ClipboardEvent) {
    const text = event.clipboardData?.getData('text') || '';
    if (text.trim().startsWith('-')) {
      event.preventDefault();
    }
  }

}


