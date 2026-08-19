import { Component, OnInit, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Router, RouterLink } from '@angular/router';

import {
  CustomSchema,
  CustomSchemaService,
  CustomSchemaSong,
} from '../../../../services/custom-schema.service';

import { SchemaPdfService } from '../../../../services/schema-pdf.service';
import { SchemaWordService } from '../../../../services/schema-word.service';

interface Author {
  name: string;
}

interface NormalSchemaSong {
  id: number;
  slug: string;
  name: string;
  authors: Author[];
}

interface NormalSchema {
  playId: number;
  slugPlayList: string;
  name: string;
  description?: string;
  songs: NormalSchemaSong[];
}

type SchemaItem = NormalSchema | CustomSchema;
type SchemaSong = NormalSchemaSong | CustomSchemaSong;

@Component({
  selector: 'app-list',
  standalone: true,
  imports: [RouterLink],
  templateUrl: './list.html',
  styleUrl: './list.scss',
})
export class List implements OnInit {
  /* =========================================================
     DATOS
  ========================================================= */

  schemas = signal<SchemaItem[]>([]);

  filteredSchemas = signal<SchemaItem[]>([]);

  search = signal('');

  loading = signal(true);

  errorMessage = signal('');

  /* =========================================================
     EXPORTACIÓN
  ========================================================= */

  generatingPdf = signal<string | null>(null);

  generatingWord = signal<string | null>(null);

  /* =========================================================
     CANTOS EXPANDIDOS
  ========================================================= */

  expandedSchemas = signal<Set<string>>(new Set<string>());

  constructor(
    private readonly http: HttpClient,
    private readonly router: Router,
    private readonly customSchemaService: CustomSchemaService,
    private readonly schemaPdfService: SchemaPdfService,
    private readonly schemaWordService: SchemaWordService,
  ) {}

  ngOnInit(): void {
    this.loadSchemas();
  }

  /* =========================================================
     CARGAR ESQUEMAS
  ========================================================= */

  private loadSchemas(): void {
    this.loading.set(true);
    this.errorMessage.set('');

    this.http.get<NormalSchema[]>('/assets/data/list-schemas.json').subscribe({
      next: (data) => {
        const normalSchemas = Array.isArray(data) ? data : [];

        const customSchemas = this.customSchemaService.getAll();

        const allSchemas: SchemaItem[] = [...normalSchemas, ...customSchemas];

        this.schemas.set(allSchemas);

        this.applySearch(allSchemas, this.search());

        this.loading.set(false);
      },

      error: (error: unknown) => {
        console.error('Error cargando los esquemas:', error);

        const customSchemas = this.customSchemaService.getAll();

        this.schemas.set(customSchemas);

        this.applySearch(customSchemas, this.search());

        this.errorMessage.set(
          customSchemas.length > 0
            ? 'No se pudieron cargar algunos esquemas originales.'
            : 'No se pudieron cargar los esquemas.',
        );

        this.loading.set(false);
      },
    });
  }

  /* =========================================================
     CREAR
  ========================================================= */

  createSchema(): void {
    this.router.navigate(['/esquemas/createschema']);
  }

  /* =========================================================
     MODIFICAR PERSONALIZADO
  ========================================================= */

  editSchema(schema: CustomSchema, event?: Event): void {
    event?.stopPropagation();

    this.router.navigate(['/esquemas/createschema'], {
      queryParams: {
        edit: schema.id,
      },
    });
  }

  /* =========================================================
     ELIMINAR PERSONALIZADO
  ========================================================= */

  deleteSchema(schema: CustomSchema, event?: Event): void {
    event?.stopPropagation();

    const confirmed = window.confirm(
      `¿Deseas eliminar el esquema "${this.getSchemaName(schema)}"?`,
    );

    if (!confirmed) {
      return;
    }

    this.customSchemaService.remove(schema.id);

    this.expandedSchemas.update((current) => {
      const updated = new Set(current);
      updated.delete(schema.slugPlayList);
      return updated;
    });

    this.loadSchemas();
  }

  /* =========================================================
     RECARGAR
  ========================================================= */

  refreshSchemas(): void {
    this.loadSchemas();
  }

  /* =========================================================
     BUSCAR
  ========================================================= */

  onSearch(event: Event): void {
    const input = event.target as HTMLInputElement;

    const value = input?.value ?? '';

    this.search.set(value);

    this.applySearch(this.schemas(), value);
  }

  /* =========================================================
     APLICAR BÚSQUEDA
  ========================================================= */

  private applySearch(schemas: SchemaItem[], value: string): void {
    const normalizedSearch = value.trim().toLowerCase();

    if (!normalizedSearch) {
      this.filteredSchemas.set(schemas);
      return;
    }

    const filtered = schemas.filter((schema) => {
      const name = this.getSchemaName(schema).toLowerCase();

      const slug = this.getSchemaSlug(schema).toLowerCase();

      const type = this.getSchemaType(schema).toLowerCase();

      const songs = this.getSongs(schema);

      const songsMatch = songs.some((song) => {
        const songName = song.name?.toLowerCase() ?? '';

        const songSlug = song.slug?.toLowerCase() ?? '';

        return songName.includes(normalizedSearch) || songSlug.includes(normalizedSearch);
      });

      return (
        name.includes(normalizedSearch) ||
        slug.includes(normalizedSearch) ||
        type.includes(normalizedSearch) ||
        songsMatch
      );
    });

    this.filteredSchemas.set(filtered);
  }

  /* =========================================================
     IDENTIFICADOR
  ========================================================= */

  getSchemaSlug(schema: SchemaItem): string {
    return schema.slugPlayList ?? '';
  }

  /* =========================================================
     NOMBRE
  ========================================================= */

  getSchemaName(schema: SchemaItem): string {
    return schema.name?.trim() || 'Esquema sin nombre';
  }

  /* =========================================================
     TIPO
  ========================================================= */

  getSchemaType(schema: SchemaItem): string {
    if (this.isUserSchema(schema)) {
      return schema.type === 'misa' ? 'Misa' : 'Personalizado';
    }

    return 'Esquema';
  }

  /* =========================================================
     PERSONALIZADO
  ========================================================= */

  isUserSchema(schema: SchemaItem): schema is CustomSchema {
    return 'isCustom' in schema && schema.isCustom === true;
  }

  /* =========================================================
     NORMAL
  ========================================================= */

  isNormalSchema(schema: SchemaItem): schema is NormalSchema {
    return !this.isUserSchema(schema);
  }

  /* =========================================================
     CANTOS
  ========================================================= */

  getSongs(schema: SchemaItem): SchemaSong[] {
    return Array.isArray(schema.songs) ? schema.songs : [];
  }

  getSongCount(schema: SchemaItem): number {
    return this.getSongs(schema).length;
  }

  /* =========================================================
     MOSTRAR / OCULTAR CANTOS
  ========================================================= */

  toggleSongs(slugPlayList: string, event?: Event): void {
    event?.stopPropagation();

    if (!slugPlayList) {
      return;
    }

    const current = new Set(this.expandedSchemas());

    if (current.has(slugPlayList)) {
      current.delete(slugPlayList);
    } else {
      current.add(slugPlayList);
    }

    this.expandedSchemas.set(current);
  }

  isSongsExpanded(slugPlayList: string): boolean {
    return this.expandedSchemas().has(slugPlayList);
  }

  /* =========================================================
     CONVERTIR ESQUEMA PERSONALIZADO
     PARA LOS SERVICIOS PDF / WORD
  ========================================================= */

  private prepareExportSchema(schema: SchemaItem): NormalSchema {
    return {
      playId: this.isUserSchema(schema) ? 0 : schema.playId,

      slugPlayList: this.getSchemaSlug(schema),

      name: this.getSchemaName(schema),

      description: 'description' in schema ? schema.description : undefined,

      songs: this.getSongs(schema).map((song) => ({
        id: song.id,
        slug: song.slug,
        name: song.name,
        authors: Array.isArray(song.authors)
          ? song.authors.map((author) => ({
              name: author?.name ?? '',
            }))
          : [],
      })),
    };
  }

  /* =========================================================
     PDF
  ========================================================= */

  async generateSchemaPdf(schema: SchemaItem, event?: Event): Promise<void> {
    event?.stopPropagation();

    const slug = this.getSchemaSlug(schema);

    if (!slug) {
      console.warn('El esquema no tiene slugPlayList.');
      return;
    }

    if (this.generatingPdf() || this.generatingWord()) {
      return;
    }

    if (!this.getSongs(schema).length) {
      console.warn('El esquema no contiene cantos.');
      return;
    }

    this.generatingPdf.set(slug);

    try {
      const exportSchema = this.prepareExportSchema(schema);

      await this.schemaPdfService.generateSchemaPdf(exportSchema);
    } catch (error: unknown) {
      console.error('Error generando PDF:', error);
    } finally {
      this.generatingPdf.set(null);
    }
  }

  /* =========================================================
     WORD
  ========================================================= */

  async generateSchemaWord(schema: SchemaItem, event?: Event): Promise<void> {
    event?.stopPropagation();

    const slug = this.getSchemaSlug(schema);

    if (!slug) {
      console.warn('El esquema no tiene slugPlayList.');
      return;
    }

    if (this.generatingPdf() || this.generatingWord()) {
      return;
    }

    if (!this.getSongs(schema).length) {
      console.warn('El esquema no contiene cantos.');
      return;
    }

    this.generatingWord.set(slug);

    try {
      const exportSchema = this.prepareExportSchema(schema);

      await this.schemaWordService.generateSchemaWord(exportSchema);
    } catch (error: unknown) {
      console.error('Error generando Word:', error);
    } finally {
      this.generatingWord.set(null);
    }
  }

  /* =========================================================
     AUTORES
  ========================================================= */

  getAuthors(song: SchemaSong): string {
    if (!Array.isArray(song.authors)) {
      return '';
    }

    return song.authors
      .map((author) => author?.name ?? '')
      .filter((name) => !!name)
      .join(', ');
  }
}
