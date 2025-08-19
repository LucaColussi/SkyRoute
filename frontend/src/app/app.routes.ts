import { Routes } from '@angular/router';
import { RegisterComponent } from './register/register.component';
import { LoginComponent } from './login/login.component';
import { HomeComponent } from './home/home.component';
import { PanelComponent} from './panel/panel.component'
import { AdminGuard } from './guards/admin.guard';
import { UserPageComponent } from './user-page/user-page.component';
import { FlightsComponent } from './flights/flights.component';
import { AirlineDashboardComponent } from './airline-dashboard/airline-dashboard.component';
import { SeatsComponent } from './seats/seats.component';
import { LuggagesComponent } from './luggages/luggages.component';
import { SeatsSelectionComponent } from './seats-selection/seats-selection.component';
import { PaymentComponent } from './payment/payment.component';
import { TicketComponent } from '../ticket/ticket.component';
import { StopoverBookingComponent } from './stopover-booking/stopover-booking.component';
import { FirstLoginPasswordChangeComponent } from './first-login-password-change/first-login-password-change.component';



export const routes: Routes = [
  { path: '', redirectTo: '/home', pathMatch: 'full' },
  { path: 'register', component: RegisterComponent },
  { path: 'login', component: LoginComponent },
  { path: 'home', component: HomeComponent },
  { path: 'panel', component: PanelComponent, canActivate: [AdminGuard]},
  { path: 'user-page', component: UserPageComponent},
  { path: 'flights', component: FlightsComponent},
  { path: 'airline-dashboard', component: AirlineDashboardComponent},
  { path: 'first-login-password-change', component: FirstLoginPasswordChangeComponent},
  { path: 'seats', component: SeatsComponent},
  { path: 'luggages', component: LuggagesComponent},
  { path: 'seats-selection', component: SeatsSelectionComponent},
  { path: 'payment', component: PaymentComponent},
  { path: 'ticket', component: TicketComponent},
  { path: 'stopover-booking', component: StopoverBookingComponent}
];
