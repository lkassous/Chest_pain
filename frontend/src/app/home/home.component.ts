import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AppIconComponent } from '../shared/components/app-icon.component';

@Component({
  selector: 'app-home',
  standalone: true,
  imports: [RouterLink, AppIconComponent],
  templateUrl: './home.component.html',
})
export class HomeComponent {}
