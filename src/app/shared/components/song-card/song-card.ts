import { Component, input } from '@angular/core';

@Component({
  selector: 'app-song-card',
  standalone: true,
  imports: [],
  templateUrl: './song-card.html',
  styleUrl: './song-card.scss',
})
export class SongCard {
  title = input('');

  category = input('');

  season = input('');
}
