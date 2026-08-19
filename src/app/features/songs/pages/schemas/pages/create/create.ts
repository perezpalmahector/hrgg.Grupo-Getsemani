import { Component, OnInit, computed, signal } from '@angular/core';

import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';

import {
  CustomSchema,
  CustomSchemaSong,
  CustomSchemaService,
} from '../../../../services/custom-schema.service';

interface Author {
  name: string;
}

interface Performer {
  name: string;
}

interface Category {
  name: string;
}

interface Song {
  id: number;
  name: string;
  slug: string;
  tonality?: string;
  tempo?: number;
  metric?: string;
  capoTasto?: number;
  authors?: Author[];
  performers?: Performer[];
  categories?: Category[];
  sections?: unknown[];
}

@Component({
  selector: 'app-create',
  standalone: true,
  imports: [],
  templateUrl: './create.html',
  styleUrl: './create.scss',
})
export class Create implements OnInit {
  name = signal('');

  search = signal('');

  songs = signal<Song[]>([]);

  selectedSongs = signal<Song[]>([]);

  loading = signal(false);

  saving = signal(false);

  errorMessage = signal('');

  successMessage = signal('');

  liturgicalCategories = [
    'Entrada',
    'Acto Penitencial',
    'Gloria',
    'Salmo',
    'Aleluya',
    'Ofertorio',
    'Santo',
    'Cordero de Dios',
    'Comunión',
    'Salida',
  ];

  private readonly excludedMassCategories = new Set([
    'credo',
    'oracion universal',
    'padre nuestro',
  ]);

  filteredSongs = computed(() => {
    const searchValue = this.search().trim().toLowerCase();

    if (!searchValue) {
      return [];
    }

    return this.songs().filter((song) => song.name.toLowerCase().includes(searchValue));
  });

  selectedCount = computed(() => this.selectedSongs().length);

  selectedLiturgicalCategories = computed(() => {
    const found = new Set<string>();

    for (const song of this.selectedSongs()) {
      for (const category of this.getCategories(song)) {
        const normalized = this.normalizeCategory(category.name);

        if (this.excludedMassCategories.has(normalized)) {
          continue;
        }

        const match = this.liturgicalCategories.find(
          (liturgicalCategory) => this.normalizeCategory(liturgicalCategory) === normalized,
        );

        if (match) {
          found.add(match);
        }
      }
    }

    return Array.from(found);
  });

  missingLiturgicalCategories = computed(() => {
    const selected = this.selectedLiturgicalCategories();

    const optionalCategories = new Set(['Gloria']);

    return this.liturgicalCategories.filter(
      (category) => !optionalCategories.has(category) && !selected.includes(category),
    );
  });

  showLiturgicalWarning = computed(() => {
    return this.selectedLiturgicalCategories().length >= 2;
  });

  constructor(
    private readonly http: HttpClient,
    private readonly router: Router,
    private readonly customSchemaService: CustomSchemaService,
  ) {}

  ngOnInit(): void {
    this.loadSongs();
  }

  private loadSongs(): void {
    this.loading.set(true);
    this.errorMessage.set('');

    this.http.get<Song[]>('/assets/data/list-songs-detail.json').subscribe({
      next: (songs) => {
        this.songs.set(Array.isArray(songs) ? songs : []);

        this.loading.set(false);
      },

      error: (error: unknown) => {
        console.error('Error cargando los cantos:', error);

        this.songs.set([]);
        this.loading.set(false);

        this.errorMessage.set('No fue posible cargar los cantos.');
      },
    });
  }

  onNameInput(event: Event): void {
    const input = event.target as HTMLInputElement;

    this.name.set(input.value);
  }

  onSearchInput(event: Event): void {
    const input = event.target as HTMLInputElement;

    this.search.set(input.value);
  }

  getCategories(song: Song): Category[] {
    if (!Array.isArray(song.categories)) {
      return [];
    }

    return song.categories.filter(
      (category) =>
        category && typeof category.name === 'string' && category.name.trim().length > 0,
    );
  }

  isSelected(song: Song): boolean {
    return this.selectedSongs().some((selectedSong) => selectedSong.slug === song.slug);
  }

  addSong(song: Song): void {
    if (this.isSelected(song)) {
      return;
    }

    this.selectedSongs.update((songs) => [...songs, song]);

    this.search.set('');
  }

  removeSong(song: Song): void {
    this.selectedSongs.update((songs) =>
      songs.filter((selectedSong) => selectedSong.slug !== song.slug),
    );
  }

  moveUp(index: number): void {
    if (index <= 0) {
      return;
    }

    this.selectedSongs.update((songs) => {
      const result = [...songs];

      [result[index - 1], result[index]] = [result[index], result[index - 1]];

      return result;
    });
  }

  moveDown(index: number): void {
    const songs = this.selectedSongs();

    if (index < 0 || index >= songs.length - 1) {
      return;
    }

    this.selectedSongs.update((current) => {
      const result = [...current];

      [result[index], result[index + 1]] = [result[index + 1], result[index]];

      return result;
    });
  }

  trackSong(_: number, song: Song): string {
    return song.slug;
  }

  trackCategory(_: number, category: Category): string {
    return category.name;
  }

  private normalizeCategory(value: string): string {
    return value
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .trim()
      .toLowerCase();
  }

  save(): void {
    this.errorMessage.set('');
    this.successMessage.set('');

    const schemaName = this.name().trim();

    if (!schemaName) {
      this.errorMessage.set('Escribe un nombre para el esquema.');

      return;
    }

    if (!this.selectedSongs().length) {
      this.errorMessage.set('Selecciona al menos un canto.');

      return;
    }

    const slug = this.createSlug(schemaName);

    const schemaSongs: CustomSchemaSong[] = this.selectedSongs().map((song, index) => ({
      id: song.id,
      slug: song.slug,
      name: song.name,
      order: index + 1,
      authors: song.authors?.map((author) => ({
        name: author.name,
      })),
    }));

    const schema: CustomSchema = {
      id: crypto.randomUUID(),
      slugPlayList: slug,
      name: schemaName,
      type: 'custom',
      songs: schemaSongs,
      isCustom: true,
    };

    this.saving.set(true);

    try {
      this.customSchemaService.add(schema);

      this.successMessage.set('Esquema guardado correctamente.');

      this.saving.set(false);

      setTimeout(() => {
        this.router.navigate(['/esquemas']);
      }, 900);
    } catch (error: unknown) {
      console.error('Error guardando el esquema:', error);

      this.saving.set(false);

      this.errorMessage.set('No fue posible guardar el esquema.');
    }
  }

  private createSlug(name: string): string {
    const baseSlug = name
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');

    return `${baseSlug || 'esquema'}-${Date.now()}`;
  }

  cancel(): void {
    this.router.navigate(['/esquemas']);
  }
}
