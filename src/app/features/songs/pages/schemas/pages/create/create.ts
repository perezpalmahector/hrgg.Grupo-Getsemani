import { Component, OnInit, computed, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { ActivatedRoute, Router } from '@angular/router';

import {
  CustomSchema,
  CustomSchemaSong,
  CustomSchemaService,
} from '../../../../services/custom-schema.service';

import { SchemaPdfService } from '../../../../services/schema-pdf.service';
import { SchemaWordService } from '../../../../services/schema-word.service';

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

  generatingPdf = signal(false);
  generatingWord = signal(false);

  errorMessage = signal('');
  successMessage = signal('');

  isEditMode = signal(false);

  private editId = '';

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
    private readonly route: ActivatedRoute,
    private readonly customSchemaService: CustomSchemaService,
    private readonly schemaPdfService: SchemaPdfService,
    private readonly schemaWordService: SchemaWordService,
  ) {}

  ngOnInit(): void {
    this.loadSongs();
  }

  private loadSongs(): void {
    this.loading.set(true);
    this.errorMessage.set('');

    this.http.get<Song[]>('/assets/data/list-songs-detail.json').subscribe({
      next: (songs) => {
        const availableSongs = Array.isArray(songs) ? songs : [];

        this.songs.set(availableSongs);
        this.loading.set(false);

        this.loadEditSchema(availableSongs);
      },

      error: (error: unknown) => {
        console.error('Error cargando los cantos:', error);

        this.songs.set([]);
        this.loading.set(false);

        this.errorMessage.set('No fue posible cargar los cantos.');
      },
    });
  }

  private loadEditSchema(availableSongs: Song[]): void {
    const editId = this.route.snapshot.queryParamMap.get('edit');

    if (!editId) {
      this.isEditMode.set(false);
      return;
    }

    this.editId = editId;
    this.isEditMode.set(true);

    const schema = this.customSchemaService.getById(editId);

    if (!schema) {
      console.error(`No se encontró el esquema personalizado: ${editId}`);

      this.errorMessage.set('No se encontró el esquema que intentas modificar.');

      return;
    }

    this.name.set(schema.name);

    const restoredSongs: Song[] = [];

    const orderedSchemaSongs = [...schema.songs].sort((a, b) => a.order - b.order);

    for (const schemaSong of orderedSchemaSongs) {
      const song = availableSongs.find(
        (availableSong) =>
          availableSong.slug === schemaSong.slug || availableSong.id === schemaSong.id,
      );

      if (song) {
        restoredSongs.push(song);
      } else {
        console.warn(`No se encontró el canto del esquema: ${schemaSong.slug}`);
      }
    }

    this.selectedSongs.set(restoredSongs);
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

    this.saving.set(true);

    const schemaSongs: CustomSchemaSong[] = this.selectedSongs().map((song, index) => ({
      id: song.id,
      slug: song.slug,
      name: song.name,
      order: index + 1,
      authors: song.authors?.map((author) => ({
        name: author.name,
      })),
    }));

    if (this.isEditMode()) {
      const existingSchema = this.customSchemaService.getById(this.editId);

      if (!existingSchema) {
        this.saving.set(false);
        this.errorMessage.set('No se encontró el esquema que intentas modificar.');
        return;
      }

      const updatedSchema: CustomSchema = {
        ...existingSchema,
        name: schemaName,
        songs: schemaSongs,
      };

      try {
        this.customSchemaService.update(updatedSchema);

        this.successMessage.set('Esquema modificado correctamente.');
        this.saving.set(false);

        setTimeout(() => {
          this.router.navigate(['/esquemas']);
        }, 900);
      } catch (error: unknown) {
        console.error('Error modificando el esquema:', error);

        this.saving.set(false);
        this.errorMessage.set('No fue posible modificar el esquema.');
      }

      return;
    }

    const slug = this.createSlug(schemaName);

    const schema: CustomSchema = {
      id: crypto.randomUUID(),
      slugPlayList: slug,
      name: schemaName,
      type: 'custom',
      songs: schemaSongs,
      isCustom: true,
    };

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

  /**
   * Genera el PDF utilizando exactamente el servicio
   * que ya existe en el proyecto.
   */
  async generatePdf(): Promise<void> {
    if (this.generatingPdf() || this.generatingWord() || this.saving()) {
      return;
    }

    const schema = this.buildExportSchema();

    if (!schema) {
      return;
    }

    this.errorMessage.set('');
    this.successMessage.set('');
    this.generatingPdf.set(true);

    try {
      await this.schemaPdfService.generateSchemaPdf(schema);
    } catch (error: unknown) {
      console.error('Error generando PDF del esquema:', error);

      this.errorMessage.set('No fue posible generar el PDF del esquema.');
    } finally {
      this.generatingPdf.set(false);
    }
  }

  /**
   * Genera Word utilizando el servicio existente.
   *
   * Se conserva la llamada al método público
   * generateSchemaWord(schema).
   */
  async generateWord(): Promise<void> {
    if (this.generatingWord() || this.generatingPdf() || this.saving()) {
      return;
    }

    const schema = this.buildExportSchema();

    if (!schema) {
      return;
    }

    this.errorMessage.set('');
    this.successMessage.set('');
    this.generatingWord.set(true);

    try {
      await this.schemaWordService.generateSchemaWord(schema);
    } catch (error: unknown) {
      console.error('Error generando Word del esquema:', error);

      this.errorMessage.set('No fue posible generar el documento Word del esquema.');
    } finally {
      this.generatingWord.set(false);
    }
  }

  /**
   * Construye un esquema temporal para exportación.
   *
   * IMPORTANTE:
   * No guarda nada en caché ni modifica el esquema.
   */
  private buildExportSchema(): {
    playId: number;
    slugPlayList: string;
    name: string;
    songs: {
      id: number;
      slug: string;
      name: string;
      authors?: {
        name: string;
      }[];
    }[];
  } | null {
    const schemaName = this.name().trim();

    if (!schemaName) {
      this.errorMessage.set('Escribe un nombre para el esquema.');
      return null;
    }

    if (!this.selectedSongs().length) {
      this.errorMessage.set('Selecciona al menos un canto antes de generar el archivo.');
      return null;
    }

    return {
      playId: 0,
      slugPlayList: this.createSlug(schemaName),
      name: schemaName,
      songs: this.selectedSongs().map((song) => ({
        id: song.id,
        slug: song.slug,
        name: song.name,
        authors: song.authors?.map((author) => ({
          name: author.name,
        })),
      })),
    };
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
