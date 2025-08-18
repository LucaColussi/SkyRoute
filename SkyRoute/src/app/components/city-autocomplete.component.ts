import { Component, Input, Output, EventEmitter, OnInit, ElementRef, ViewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { CityService, City } from '../services/city.service';
import { debounceTime, distinctUntilChanged, switchMap } from 'rxjs/operators';
import { Subject } from 'rxjs';

@Component({
  selector: 'app-city-autocomplete',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="relative">
      <input
        #inputRef
        type="text"
        [placeholder]="placeholder"
        [(ngModel)]="inputValue"
        (input)="onInput($event)"
        (focus)="onFocus()"
        (blur)="onBlur()"
        (keydown)="onKeyDown($event)"
        [class]="inputClass"
        [required]="required"
      />
      
      <div 
        *ngIf="showSuggestions && suggestions.length > 0" 
        class="absolute z-50 w-full mt-1 bg-white border border-gray-300 rounded-md shadow-lg max-h-60 overflow-auto">
        <div
          *ngFor="let city of suggestions; let i = index"
          class="px-3 py-2 cursor-pointer hover:bg-blue-50 transition-colors"
          [class.bg-blue-100]="i === selectedIndex"
          (mousedown)="selectCity(city)"
          (mouseenter)="selectedIndex = i">
          <div class="text-sm font-medium text-gray-900">{{ city.name }}</div>
          <div class="text-xs text-gray-500" *ngIf="city.airportName">Aeroporto: {{ city.airportName }}</div>
          <div class="text-xs text-gray-400" *ngIf="!city.airportName">Aeroporto non disponibile</div>
        </div>
      </div>
      
      <!-- Indicatore di caricamento -->
      <div *ngIf="loading" class="absolute right-3 top-1/2 transform -translate-y-1/2">
        <div class="animate-spin rounded-full h-4 w-4 border-b-2 border-blue-600"></div>
      </div>
    </div>
  `,
  styleUrls: []
})
export class CityAutocompleteComponent implements OnInit {
  @Input() placeholder = 'Inserisci città...';
  @Input() inputClass = 'mt-1 w-full border border-gray-300 rounded-md shadow-sm px-3 py-2 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-gray-900 focus:border-gray-900';
  @Input() required = false;
  @Input() value = '';
  
  @Output() citySelected = new EventEmitter<string>();
  @Output() valueChange = new EventEmitter<string>();

  @ViewChild('inputRef') inputRef!: ElementRef;

  inputValue = '';
  suggestions: City[] = [];
  showSuggestions = false;
  loading = false;
  selectedIndex = -1;

  private searchSubject = new Subject<string>();

  constructor(private cityService: CityService) {}

  ngOnInit() {
    this.inputValue = this.value;

    // Configurazione del debounce per la ricerca
    this.searchSubject.pipe(
      debounceTime(300),
      distinctUntilChanged(),
      switchMap(query => {
        this.loading = true;
        return this.cityService.searchCities(query);
      })
    ).subscribe({
      next: (cities) => {
        this.suggestions = cities;
        this.loading = false;
        this.showSuggestions = true;
        this.selectedIndex = -1;
      },
      error: (err) => {
        console.error('Errore nella ricerca delle città:', err);
        this.loading = false;
        this.suggestions = [];
      }
    });
  }

  onInput(event: any) {
    const value = event.target.value;
    this.inputValue = value;
    this.valueChange.emit(value);
    
    if (value.length >= 1) {
      this.searchSubject.next(value);
    } else {
      this.suggestions = [];
      this.showSuggestions = false;
    }
  }

  onFocus() {
    if (this.inputValue.length >= 1) {
      this.searchSubject.next(this.inputValue);
    } else {
      // Mostra tutte le città disponibili quando si fa focus su un campo vuoto
      this.loading = true;
      this.cityService.getCities().subscribe({
        next: (cities) => {
          this.suggestions = cities;
          this.loading = false;
          this.showSuggestions = true;
          this.selectedIndex = -1;
        },
        error: (err) => {
          console.error('Errore nel caricamento delle città:', err);
          this.loading = false;
        }
      });
    }
  }

  onBlur() {
    // Ritarda la chiusura per permettere il click sui suggerimenti
    setTimeout(() => {
      this.showSuggestions = false;
    }, 150);
  }

  onKeyDown(event: KeyboardEvent) {
    if (!this.showSuggestions || this.suggestions.length === 0) return;

    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault();
        this.selectedIndex = Math.min(this.selectedIndex + 1, this.suggestions.length - 1);
        break;
      case 'ArrowUp':
        event.preventDefault();
        this.selectedIndex = Math.max(this.selectedIndex - 1, -1);
        break;
      case 'Enter':
        event.preventDefault();
        if (this.selectedIndex >= 0 && this.selectedIndex < this.suggestions.length) {
          this.selectCity(this.suggestions[this.selectedIndex]);
        }
        break;
      case 'Escape':
        this.showSuggestions = false;
        this.selectedIndex = -1;
        break;
    }
  }

  selectCity(city: City) {
    // Mostra città + aeroporto nel campo, ma emetti solo il nome città
    const display = city.airportName ? `${city.name} — ${city.airportName}` : city.name;
    this.inputValue = display;
    this.showSuggestions = false;
    this.selectedIndex = -1;
    this.citySelected.emit(city.name);
    this.valueChange.emit(city.name);
  }
}
