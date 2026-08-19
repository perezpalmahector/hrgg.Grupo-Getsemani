import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'app-about-preview',
  standalone: true,
  imports: [RouterLink],
  templateUrl: './about-preview.html',
  styleUrl: './about-preview.scss',
})
export class AboutPreview {
  readonly benefits = [
    'Cantos para la Liturgia',
    'Música para Rosario y Novenas',
    'Esquemas para celebraciones',
    'Recursos para Coros',
    'Material de Formación',
  ];
}
