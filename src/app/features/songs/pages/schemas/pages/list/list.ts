import { Component, OnInit, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { RouterLink } from '@angular/router';

import { SchemaPdfService } from '../../../../services/schema-pdf.service';
import { SchemaWordService } from '../../../../services/schema-word.service';

interface Author {
  name: string;
}

interface SchemaSong {
  id: number;
  slug: string;
  name: string;
  authors: Author[];
}

interface Schema {
  playId: number;
  slugPlayList: string;
  name: string;
  songs: SchemaSong[];
}

@Component({
  selector: 'app-list',
  standalone: true,
  imports: [RouterLink],
  templateUrl: './list.html',
  styleUrl: './list.scss',
})
export class List implements OnInit {
  schemas = signal<Schema[]>([]);

  filteredSchemas = signal<Schema[]>([]);

  search = signal('');

  /*
   * ============================================================
   * ESTADO PDF
   * ============================================================
   *
   * Ahora utilizamos slugPlayList como identificador.
   */
  generatingPdf = signal<string | null>(null);

  /*
   * ============================================================
   * ESTADO WORD
   * ============================================================
   */
  generatingWord = signal<string | null>(null);

  /*
   * ============================================================
   * CANTOS EXPANDIDOS
   * ============================================================
   *
   * Se guardan los slugPlayList de los esquemas abiertos.
   */
  expandedSchemas = signal<Set<string>>(new Set<string>());

  constructor(
    private readonly http: HttpClient,
    private readonly schemaPdfService: SchemaPdfService,
    private readonly schemaWordService: SchemaWordService,
  ) {}

  ngOnInit(): void {
    this.loadSchemas();
  }

  /*
   * ============================================================
   * CARGAR ESQUEMAS
   * ============================================================
   */

  private loadSchemas(): void {
    this.http.get<Schema[]>('/assets/data/list-schemas.json').subscribe({
      next: (schemas) => {
        this.schemas.set(schemas);

        this.filteredSchemas.set(schemas);
      },

      error: (error: unknown) => {
        console.error('Error cargando los esquemas:', error);

        this.schemas.set([]);

        this.filteredSchemas.set([]);
      },
    });
  }

  /*
   * ============================================================
   * BUSCAR
   * ============================================================
   */

  onSearch(event: Event): void {
    const input = event.target as HTMLInputElement;

    const value = input.value ?? '';

    this.search.set(value);

    const normalizedSearch = value.trim().toLowerCase();

    if (!normalizedSearch) {
      this.filteredSchemas.set(this.schemas());

      return;
    }

    const filtered = this.schemas().filter((schema) => {
      const schemaName = schema.name?.toLowerCase() ?? '';

      const schemaSlug = schema.slugPlayList?.toLowerCase() ?? '';

      const songsMatch = schema.songs?.some((song) => {
        const songName = song.name?.toLowerCase() ?? '';

        const songSlug = song.slug?.toLowerCase() ?? '';

        return songName.includes(normalizedSearch) || songSlug.includes(normalizedSearch);
      });

      return (
        schemaName.includes(normalizedSearch) ||
        schemaSlug.includes(normalizedSearch) ||
        Boolean(songsMatch)
      );
    });

    this.filteredSchemas.set(filtered);
  }

  /*
   * ============================================================
   * MOSTRAR / OCULTAR CANTOS
   * ============================================================
   */

  toggleSongs(slugPlayList: string): void {
    const current = new Set(this.expandedSchemas());

    if (current.has(slugPlayList)) {
      current.delete(slugPlayList);
    } else {
      current.add(slugPlayList);
    }

    this.expandedSchemas.set(current);
  }

  /*
   * ============================================================
   * SABER SI ESTÁ EXPANDIDO
   * ============================================================
   */

  isSongsExpanded(slugPlayList: string): boolean {
    return this.expandedSchemas().has(slugPlayList);
  }

  /*
   * ============================================================
   * GENERAR PDF
   * ============================================================
   */

  async generateSchemaPdf(schema: Schema): Promise<void> {
    if (!schema?.slugPlayList) {
      console.warn('El esquema no tiene slugPlayList.');

      return;
    }

    /*
     * Evitar generar PDF y Word
     * simultáneamente.
     */
    if (this.generatingPdf() || this.generatingWord()) {
      return;
    }

    this.generatingPdf.set(schema.slugPlayList);

    try {
      await this.schemaPdfService.generateSchemaPdf(schema);
    } catch (error: unknown) {
      console.error('Error generando PDF:', error);
    } finally {
      this.generatingPdf.set(null);
    }
  }

  /*
   * ============================================================
   * GENERAR WORD
   * ============================================================
   */

  async generateSchemaWord(schema: Schema): Promise<void> {
    if (!schema?.slugPlayList) {
      console.warn('El esquema no tiene slugPlayList.');

      return;
    }

    /*
     * Evitar generar PDF y Word
     * simultáneamente.
     */
    if (this.generatingPdf() || this.generatingWord()) {
      return;
    }

    this.generatingWord.set(schema.slugPlayList);

    try {
      await this.schemaWordService.generateSchemaWord(schema);
    } catch (error: unknown) {
      console.error('Error generando Word:', error);
    } finally {
      this.generatingWord.set(null);
    }
  }

  /*
   * ============================================================
   * AUTORES
   * ============================================================
   */

  getAuthors(song: SchemaSong): string {
    return (
      song.authors
        ?.map((author) => author.name)
        .filter((name) => !!name)
        .join(', ') || ''
    );
  }
}
