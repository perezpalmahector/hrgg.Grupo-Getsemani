import { Component, OnInit, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';

interface Author {
  id: number;
  name: string;
}

interface SongCategory {
  id: number;
  name: string;
  parentTypeId?: number;
  levelNumber: number;
}

interface Song {
  id: number;
  name: string;
  authors: Author[];
  capoTasto?: number;
  slug: string;
  categories?: SongCategory[];
}

@Component({
  selector: 'app-list',
  standalone: true,
  imports: [],
  templateUrl: './list.html',
  styleUrl: './list.scss',
})
export class List implements OnInit {
  songs = signal<Song[]>([]);
  filteredSongs = signal<Song[]>([]);

  search = signal('');
  selectedCategory = signal('');

  categories = signal<string[]>([]);

  constructor(
    private http: HttpClient,
    private router: Router,
  ) {}

  ngOnInit(): void {
    this.http.get<Song[]>('/assets/data/list-songs.json').subscribe((data) => {
      this.songs.set(data);

      this.categories.set(this.getCategories(data));

      this.applyFilters();
    });
  }

  onSearch(event: Event): void {
    const value = (event.target as HTMLInputElement).value;

    this.search.set(value);

    this.applyFilters();
  }

  onCategoryChange(event: Event): void {
    const value = (event.target as HTMLSelectElement).value;

    this.selectedCategory.set(value);

    this.applyFilters();
  }

  /**
   * Aplica los filtros y ordena siempre
   * los resultados alfabéticamente por nombre.
   */
  private applyFilters(): void {
    const searchValue = this.search().trim().toLowerCase();
    const categoryValue = this.selectedCategory().trim().toLowerCase();

    const result = this.songs()
      .filter((song) => {
        const matchesSearch = searchValue === '' || song.name.toLowerCase().includes(searchValue);

        const songCategories = this.getSongCategories(song).map((category) =>
          category.name.trim().toLowerCase(),
        );

        const matchesCategory =
          categoryValue === '' || songCategories.some((category) => category === categoryValue);

        return matchesSearch && matchesCategory;
      })
      .sort((a, b) =>
        a.name.localeCompare(b.name, 'es', {
          sensitivity: 'base',
        }),
      );

    this.filteredSongs.set(result);
  }

  /**
   * Obtiene todas las categorías únicas
   * presentes en las canciones.
   */
  private getCategories(songs: Song[]): string[] {
    const categories = new Set<string>();

    for (const song of songs) {
      const songCategories = this.getSongCategories(song);

      for (const category of songCategories) {
        const cleanCategory = category.name.trim();

        if (cleanCategory !== '') {
          categories.add(cleanCategory);
        }
      }
    }

    return Array.from(categories).sort((a, b) =>
      a.localeCompare(b, 'es', {
        sensitivity: 'base',
      }),
    );
  }

  /**
   * Obtiene las categorías asociadas
   * a una canción.
   */
  private getSongCategories(song: Song): SongCategory[] {
    if (!Array.isArray(song.categories)) {
      return [];
    }

    return song.categories.filter(
      (category) => category && typeof category.name === 'string' && category.name.trim() !== '',
    );
  }

  /**
   * Devuelve los autores separados por coma.
   */
  getAuthors(song: Song): string {
    return song.authors?.map((author) => author.name).join(', ') ?? '';
  }

  /**
   * Indica si alguna canción tiene capoTasto.
   */
  hascapoTasto(): boolean {
    return this.songs().some((song) => song.capoTasto !== undefined && song.capoTasto !== null);
  }

  /**
   * Abre el detalle del canto.
   */
  openSong(slug: string): void {
    this.router.navigate(['/cantos', slug]);
  }
}
