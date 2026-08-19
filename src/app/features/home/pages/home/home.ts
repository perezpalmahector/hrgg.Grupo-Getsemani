import { Component } from '@angular/core';
import { Hero } from '../../components/hero/hero';
import { Navbar } from '../../../../layout/public-layout/navbar/navbar';
import { Categories } from '../../../admin/categories/categories';
import { FeaturedSongs } from '../../components/featured-songs/featured-songs';
import { AboutPreview } from '../../components/about-preview/about-preview';
import { ServicesPreview } from '../../components/services-preview/services-preview';

@Component({
  selector: 'app-home',
  standalone: true,
  imports: [Hero, Navbar, Categories, FeaturedSongs, AboutPreview, ServicesPreview],
  templateUrl: './home.html',
  styleUrl: './home.scss',
})
export class Home {}
