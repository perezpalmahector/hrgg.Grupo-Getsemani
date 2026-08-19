import { Component } from '@angular/core';
import { SongCard } from '../../../../shared/components/song-card/song-card';

@Component({
  selector: 'app-featured-songs',
  standalone: true,
  imports: [SongCard],
  templateUrl: './featured-songs.html',
  styleUrl: './featured-songs.scss',
})
export class FeaturedSongs {}
