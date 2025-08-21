import { Routes } from '@angular/router';
import { RegisterComponent } from './register/register.component';
import { LoginComponent } from './login/login.component';
import { HomeComponent } from './home/home.component';
import { PanelComponent} from './panel/panel.component'
import { AdminGuard } from './guards/admin.guard';
import { NonAdminGuard } from './guards/non-admin.guard';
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
  { path: 'register', component: RegisterComponent, canActivate: [NonAdminGuard] },
  { path: 'login', component: LoginComponent, canActivate: [NonAdminGuard] },
  { path: 'home', component: HomeComponent, canActivate: [NonAdminGuard] },
  { path: 'panel', component: PanelComponent, canActivate: [AdminGuard] },
  { path: 'user-page', component: UserPageComponent, canActivate: [NonAdminGuard] },
  { path: 'flights', component: FlightsComponent, canActivate: [NonAdminGuard] },
  { path: 'airline-dashboard', component: AirlineDashboardComponent, canActivate: [NonAdminGuard] },
  { path: 'first-login-password-change', component: FirstLoginPasswordChangeComponent, canActivate: [NonAdminGuard] },
  { path: 'seats', component: SeatsComponent, canActivate: [NonAdminGuard] },
  { path: 'luggages', component: LuggagesComponent, canActivate: [NonAdminGuard] },
  { path: 'seats-selection', component: SeatsSelectionComponent, canActivate: [NonAdminGuard] },
  { path: 'payment', component: PaymentComponent, canActivate: [NonAdminGuard] },
  { path: 'ticket', component: TicketComponent, canActivate: [NonAdminGuard] },
  { path: 'stopover-booking', component: StopoverBookingComponent, canActivate: [NonAdminGuard] }
];
