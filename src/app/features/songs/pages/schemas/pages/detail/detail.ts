import { Component, OnInit, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { ActivatedRoute, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';

import { SchemaPdfService } from '../../../../services/schema-pdf.service';
import { SchemaWordService } from '../../../../services/schema-word.service';
import { CustomSchema, CustomSchemaService } from '../../../../services/custom-schema.service';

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
  selector: 'app-schema-detail',
  standalone: true,
  imports: [RouterLink, RouterLinkActive, RouterOutlet],
  templateUrl: './detail.html',
  styleUrl: './detail.scss',
})
export class Detail implements OnInit {
  schema = signal<Schema | null>(null);

  loading = signal(true);

  error = signal(false);

  /**
   * ============================================================
   * ESTADOS DE GENERACIÓN
   * ============================================================
   */

  generatingPdf = signal(false);

  generatingWord = signal(false);

  constructor(
    private readonly http: HttpClient,
    private readonly route: ActivatedRoute,

    // ==========================================================
    // ESQUEMAS PERSONALIZADOS
    // ==========================================================
    private readonly customSchemaService: CustomSchemaService,

    // ==========================================================
    // SERVICIOS DE EXPORTACIÓN
    // ==========================================================
    private readonly schemaPdfService: SchemaPdfService,
    private readonly schemaWordService: SchemaWordService,
  ) {}

  ngOnInit(): void {
    const slug = this.route.snapshot.paramMap.get('slug');

    if (!slug) {
      this.loading.set(false);
      this.error.set(true);

      return;
    }

    this.loadSchema(slug);
  }

  /**
   * ============================================================
   * CARGAR ESQUEMA
   * ============================================================
   *
   * Primero buscamos el esquema en localStorage.
   *
   * Esto es necesario para los esquemas creados por el usuario.
   *
   * Si no existe como esquema personalizado,
   * buscamos en list-schemas.json.
   * ============================================================
   */

  private loadSchema(slug: string): void {
    this.loading.set(true);
    this.error.set(false);

    // ==========================================================
    // 1. BUSCAR ESQUEMA PERSONALIZADO
    // ==========================================================

    const customSchema: CustomSchema | null = this.customSchemaService.getBySlug(slug);

    if (customSchema) {
      /**
       * Convertimos CustomSchema al formato Schema
       * que ya utiliza esta pantalla y los servicios PDF/Word.
       */

      const schema: Schema = {
        playId: 0,
        slugPlayList: customSchema.slugPlayList,
        name: customSchema.name,

        songs: customSchema.songs.map((song) => ({
          id: song.id,
          slug: song.slug,
          name: song.name,
          authors: song.authors ?? [],
        })),
      };

      this.schema.set(schema);
      this.loading.set(false);
      this.error.set(false);

      return;
    }

    // ==========================================================
    // 2. BUSCAR ESQUEMA NORMAL EN JSON
    // ==========================================================

    this.http.get<Schema[]>('/assets/data/list-schemas.json').subscribe({
      next: (schemas) => {
        const found = schemas.find((schema) => schema.slugPlayList === slug);

        if (found) {
          this.schema.set(found);
          this.error.set(false);
        } else {
          this.schema.set(null);
          this.error.set(true);
        }

        this.loading.set(false);
      },

      error: (error) => {
        console.error('Error cargando el esquema:', error);

        this.schema.set(null);
        this.error.set(true);
        this.loading.set(false);
      },
    });
  }

  /**
   * ============================================================
   * GENERAR PDF
   * ============================================================
   *
   * NO modificar el servicio.
   *
   * Se mantiene:
   *
   * generateSchemaPdf(schema)
   * ============================================================
   */

  async generatePdf(): Promise<void> {
    const schema = this.schema();

    if (!schema) {
      return;
    }

    /**
     * Evitar doble clic.
     */

    if (this.generatingPdf() || this.generatingWord()) {
      return;
    }

    this.generatingPdf.set(true);

    try {
      await this.schemaPdfService.generateSchemaPdf(schema);
    } catch (error: unknown) {
      console.error('Error generando PDF:', error);
    } finally {
      this.generatingPdf.set(false);
    }
  }

  /**
   * ============================================================
   * GENERAR WORD
   * ============================================================
   *
   * Se mantiene exactamente:
   *
   * generateSchemaWord(schema)
   * ============================================================
   */

  async generateWord(): Promise<void> {
    const schema = this.schema();

    if (!schema) {
      return;
    }

    /**
     * Evitar doble clic.
     */

    if (this.generatingPdf() || this.generatingWord()) {
      return;
    }

    this.generatingWord.set(true);

    try {
      await this.schemaWordService.generateSchemaWord(schema);
    } catch (error: unknown) {
      console.error('Error generando Word:', error);
    } finally {
      this.generatingWord.set(false);
    }
  }

  /**
   * ============================================================
   * AUTORES
   * ============================================================
   */

  getAuthors(song: SchemaSong): string {
    return song.authors?.map((author) => author.name).join(', ') || '';
  }
}
