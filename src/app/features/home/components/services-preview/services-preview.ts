import { Component } from '@angular/core';

@Component({
  selector: 'app-services-preview',
  standalone: true,
  imports: [],
  templateUrl: './services-preview.html',
  styleUrl: './services-preview.scss',
})
export class ServicesPreview {
  readonly services = [
    {
      icon: '🎵',
      title: 'Animación de Misas',
      description: 'Celebraciones litúrgicas.',
    },

    {
      icon: '💒',
      title: 'Bodas',
      description: 'Música para el sacramento del matrimonio.',
    },

    {
      icon: '📿',
      title: 'Rosarios',
      description: 'Rosarios y Novenas.',
    },

    {
      icon: '🙏',
      title: 'Hora Santa',
      description: 'Adoración al Santísimo.',
    },

    {
      icon: '🎤',
      title: 'Conciertos',
      description: 'Eventos de evangelización.',
    },

    {
      icon: '📖',
      title: 'Formación',
      description: 'Capacitación para ministerios de música.',
    },
  ];
}
